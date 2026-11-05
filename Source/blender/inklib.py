"""
INKBOLT Blender core: palette, chunky bevelled primitives, baked inverted-hull
ink outlines, posterised AO in vertex colour, named parts/sockets, actions and
GLB export. Used by build_assets.py; every family module builds on this.

Conventions
-----------
* All modelling is authored in GAME space: metres, +Y up, the model faces +Z,
  feet on y = 0. The exporter turns Blender's Z-up into glTF Y-up, so every
  mesh and transform is mapped game -> Blender once (M_G2B) when written.
* A Part is one mesh (one material, one draw call). Each primitive added to a
  part is bevelled on its own (bmesh bevel, the same operator the Bevel
  modifier runs), painted per face from the family palette, and optionally
  added to the part's ink hull.
* Faces carry a palette index in material_index while building. On write it
  becomes a UV pointing at the centre of that 8 x 8 px palette cell, and the
  mesh collapses to the single family material.
* The hull (brief 3.3): a copy of the hulled primitives pushed out along the
  vertex normals by the family hull offset, faces flipped, painted Ink, with
  vertex-colour alpha 0 so the runtime toon patch leaves it unlit.
* Vertex colour RGB is a 2-step posterised AO bake (BVH ray casts over the
  assembled asset), alpha is 1 on the body and 0 on the hull.
"""
import math
import os
import random

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.bvhtree import BVHTree

FPS = 30
HULL_IDX = 100          # marker material index for hull faces
M_G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
M_B2G = M_G2B.inverted()

# ------------------------------------------------------------------ colours
HEX = {
    # brief 2.1 global palette
    'ink': '#15121C', 'paper': '#FFFDF7', 'cream': '#FFF1D6', 'sky': '#8ED2FF',
    'teal': '#12C7B6', 'tangerine': '#FF8A3D', 'bubblegum': '#FF7FB0', 'sand': '#F6D57A',
    'purple': '#8A6CD8', 'health': '#5BCF4A', 'ammo': '#2F7BEA', 'red': '#F0443A',
    'amber': '#FFB21E', 'gunmetal': '#2B2A33', 'shadow': '#5E4F8C',
    'chip': '#12C7B6', 'shard': '#FF7FB0', 'gold': '#FFC23A',
    # robot body colours (brief 2.1)
    'tin': '#C9CFD6', 'rust': '#D9663B', 'bin': '#4FA36A', 'bottle': '#3E86D8',
    'jar': '#F08A2E', 'steel': '#7D8796', 'can': '#E2483D', 'dump': '#2F7F5E',
    'lid': '#6E7480',
    # supporting tones (all derived from the brief palette family)
    'chrome': '#E4E9EF', 'midsteel': '#9AA3B2', 'rubber': '#3A3842', 'pool': '#5BD3F0',
    'glass': '#9FD8F5', 'label': '#FFE7B0', 'tape': '#E9D9A8', 'mint': '#9BE3C6',
    'lilac': '#B9A6EE', 'peach': '#FFC09A', 'wood': '#C98B4E', 'olive': '#8FA65A',
}


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def rgb_hex(c):
    return '#%02X%02X%02X' % tuple(max(0, min(255, int(round(v * 255)))) for v in c)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def variant(name):
    """'x' -> base colour, 'x_edge' -> worn-paint edge highlight,
    'x_dark' -> recess tone leaning toward Shadow Tint, 'x_hi' -> sun-side light."""
    if name.endswith('_edge'):
        base = hex_rgb(HEX[name[:-5]])
        lum = 0.3 * base[0] + 0.59 * base[1] + 0.11 * base[2]
        return mix(base, hex_rgb(HEX['paper']), 0.42 if lum < 0.3 else 0.3)
    if name.endswith('_dark'):
        base = hex_rgb(HEX[name[:-5]])
        sh = hex_rgb(HEX['shadow'])
        return mix(tuple(v * 0.72 for v in base), sh, 0.18)
    if name.endswith('_hi'):
        return mix(hex_rgb(HEX[name[:-3]]), hex_rgb(HEX['paper']), 0.55)
    return hex_rgb(HEX[name])


class Palette:
    """One 64 x 64 PNG per family: 8 x 8 cells of 8 x 8 px, nearest filtered."""

    def __init__(self, family):
        self.family = family
        self.names = []
        self.idx('ink')       # cell 0 is always Ink (hulls and crease lines)

    def idx(self, name):
        if name not in self.names:
            if len(self.names) >= 64:
                raise RuntimeError('palette %s is full (64 cells)' % self.family)
            variant(name)  # validates the name
            self.names.append(name)
        return self.names.index(name)

    def uv(self, i):
        col, row = i % 8, i // 8
        return ((col + 0.5) / 8.0, (row + 0.5) / 8.0)

    def save(self, path):
        W = 64
        px = [0.0] * (W * W * 4)
        for i, n in enumerate(self.names):
            c = variant(n)
            col, row = i % 8, i // 8
            for y in range(row * 8, row * 8 + 8):
                for x in range(col * 8, col * 8 + 8):
                    o = (y * W + x) * 4
                    px[o:o + 4] = [c[0], c[1], c[2], 1.0]
        img = bpy.data.images.new('PAL_' + self.family.upper(), W, W, alpha=False)
        img.pixels = px
        img.filepath_raw = path
        img.file_format = 'PNG'
        img.save()
        self.image = img
        return img

    def material(self):
        mat = bpy.data.materials.new('PAL_' + self.family.upper())
        try:
            mat.use_nodes = True
        except Exception:
            pass
        nt = mat.node_tree
        bsdf = None
        for n in nt.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                bsdf = n
        if bsdf is None:
            bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
            out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
            nt.links.new(bsdf.outputs[0], out.inputs[0])
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = self.image
        tex.interpolation = 'Closest'
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 1.0
        bsdf.inputs['Metallic'].default_value = 0.0
        self.mat = mat
        return mat


# ------------------------------------------------------------------ bmesh helpers
def _edge_angle(e):
    if len(e.link_faces) != 2:
        return math.pi
    return e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.0)


def _sharpen(bm, deg):
    lim = math.radians(deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = _edge_angle(e) < lim


def _paint(bm, idx):
    for f in bm.faces:
        f.material_index = idx


def _bevel(bm, width, seg, edges=None, wear_idx=None, min_angle=25.0):
    """Bevel edges sharper than min_angle. New faces take the worn-edge cell."""
    if width <= 0 or seg <= 0:
        return
    bm.normal_update()
    lim = math.radians(min_angle)
    geom = edges if edges is not None else [e for e in bm.edges if _edge_angle(e) > lim]
    if not geom:
        return
    res = bmesh.ops.bevel(bm, geom=geom, offset=width, offset_type='OFFSET', segments=seg,
                          profile=0.5, affect='EDGES', clamp_overlap=True, loop_slide=True)
    if wear_idx is not None:
        for f in res.get('faces', []):
            if isinstance(f, bmesh.types.BMFace):
                f.material_index = wear_idx(f.material_index)
    bm.normal_update()


def bm_append(dst, src, mat=None):
    """Copy src into dst (optionally transformed); keeps material, smooth, sharp."""
    flip = mat is not None and mat.determinant() < 0
    vmap = {}
    for v in src.verts:
        vmap[v] = dst.verts.new((mat @ v.co) if mat is not None else v.co.copy())
    for f in src.faces:
        vs = [vmap[l.vert] for l in f.loops]
        if flip:
            vs.reverse()
        try:
            nf = dst.faces.new(vs)
        except ValueError:
            continue
        nf.material_index = f.material_index
        nf.smooth = f.smooth
    for e in src.edges:
        if not e.smooth:
            de = dst.edges.get((vmap[e.verts[0]], vmap[e.verts[1]]))
            if de is not None:
                de.smooth = False
    return vmap


def tri_count(bm):
    return sum(len(f.verts) - 2 for f in bm.faces)


def M_at(at=(0, 0, 0), rot=(0, 0, 0), scale=1.0, order='XYZ'):
    if isinstance(scale, (int, float)):
        scale = (scale, scale, scale)
    if isinstance(rot, Quaternion):
        R = rot.to_matrix().to_4x4()
    elif isinstance(rot, Matrix):
        R = rot.to_4x4()
    else:
        R = Euler(rot, order).to_matrix().to_4x4()
    return Matrix.Translation(Vector(at)) @ R @ Matrix.Diagonal(Vector((scale[0], scale[1], scale[2], 1.0)))


def look_rot(direction, up=(0, 1, 0)):
    """Rotation matrix whose local +Z points along direction."""
    d = Vector(direction).normalized()
    u = Vector(up)
    if abs(d.dot(u)) > 0.98:
        u = Vector((1, 0, 0))
    x = u.cross(d).normalized()
    y = d.cross(x).normalized()
    m = Matrix((x, y, d)).transposed()
    return m.to_4x4()


# ------------------------------------------------------------------ primitives
# Every primitive returns a fresh bmesh in local game space with faces painted.
def prim_box(sx, sy, sz, ci, bev=0.0, seg=1, taper=None, wear=None, sharp=35.0):
    """Box centred on the origin. taper=(tx, tz) scales the top face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
        if taper and v.co.y > 0:
            v.co.x *= taper[0]
            v.co.z *= taper[1]
    _paint(bm, ci)
    b = min(bev, 0.45 * min(sx, sy, sz))
    _bevel(bm, b, seg, wear_idx=wear)
    _sharpen(bm, sharp)
    return bm


def prim_cyl(r1, r2, h, n, ci, bev=0.0, seg=1, caps=True, cap_ci=None, wear=None, sharp=55.0,
             phase=0.0):
    """Cylinder/cone along +Y centred on the origin (r1 bottom, r2 top)."""
    bm = bmesh.new()
    rings = []
    for k, (y, r) in enumerate(((-h / 2, r1), (h / 2, r2))):
        ring = []
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            ring.append(bm.verts.new((r * math.cos(a), y, -r * math.sin(a))))
        rings.append(ring)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
        f.material_index = ci
    if caps:
        if r2 > 1e-5:
            f = bm.faces.new(rings[1])
            f.material_index = cap_ci if cap_ci is not None else ci
        if r1 > 1e-5:
            f = bm.faces.new(list(reversed(rings[0])))
            f.material_index = cap_ci if cap_ci is not None else ci
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev > 0 and caps:
        bm.normal_update()
        rim = [e for e in bm.edges if _edge_angle(e) > math.radians(60)]
        _bevel(bm, min(bev, 0.4 * h, 0.4 * max(r1, r2)), seg, edges=rim, wear_idx=wear)
    _sharpen(bm, sharp)
    return bm


def prim_lathe(profile, n, cols, sharp=50.0, phase=0.0, jitter=0.0, seed=1, dent=None,
               face_col=None):
    """Revolve [(r, y), ...] around +Y. cols: one palette index or one per segment.
    jitter: random radial dents (metres). dent: (angle, y, depth, radius) push-in.
    face_col(seg_index, angle) -> palette index or None (per-face paint)."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    rings = []
    for k, (r, y) in enumerate(profile):
        if r < 1e-6:
            rings.append([bm.verts.new((0, y, 0))])
            continue
        ring = []
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            rr = r
            if jitter and 0 < k < len(profile) - 1:
                rr += (rnd.random() - 0.5) * 2 * jitter
            if dent:
                da = math.atan2(math.sin(a - dent[0]), math.cos(a - dent[0]))
                d2 = (da * r) ** 2 + (y - dent[1]) ** 2
                rr -= dent[2] * math.exp(-d2 / (dent[3] ** 2))
            ring.append(bm.verts.new((rr * math.cos(a), y, -rr * math.sin(a))))
        rings.append(ring)
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        ci = cols[k] if isinstance(cols, (list, tuple)) else cols
        for i in range(n):
            j = (i + 1) % n
            a_mid = phase + 2 * math.pi * (i + 0.5) / n
            cc = ci
            if face_col is not None:
                fc = face_col(k, a_mid)
                if fc is not None:
                    cc = fc
            if len(A) == 1 and len(B) == 1:
                continue
            if len(A) == 1:
                vs = (A[0], B[i], B[j])
            elif len(B) == 1:
                vs = (A[i], B[0], A[j])
                vs = (A[j], A[i], B[0])
            else:
                vs = (A[i], A[j], B[j], B[i])
            try:
                f = bm.faces.new(vs)
                f.material_index = cc
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _sharpen(bm, sharp)
    return bm


def prim_tube(points, radius, n, ci, caps=True, sharp=60.0, radii=None, phase=0.0, cols=None):
    """Sweep an n-gon along points (parallel-transport frames)."""
    pts = [Vector(p) for p in points]
    bm = bmesh.new()
    rings = []
    prev_n = None
    for k, p in enumerate(pts):
        if k == 0:
            t = (pts[1] - pts[0]).normalized()
        elif k == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[k] - pts[k - 1]).normalized() + (pts[k + 1] - pts[k]).normalized()).normalized()
        if prev_n is None:
            ref = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
            nrm = t.cross(ref).normalized()
        else:
            nrm = (prev_n - t * prev_n.dot(t)).normalized()
        prev_n = nrm
        bin_ = t.cross(nrm).normalized()
        r = radii[k] if radii else radius
        ring = []
        for i in range(n):
            a = phase + 2 * math.pi * i / n
            ring.append(bm.verts.new(p + (nrm * math.cos(a) + bin_ * math.sin(a)) * r))
        rings.append(ring)
    for k in range(len(rings) - 1):
        ci_k = cols[k] if cols else ci
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            f.material_index = ci_k
    if caps:
        f = bm.faces.new(list(reversed(rings[0])))
        f.material_index = ci
        f = bm.faces.new(rings[-1])
        f.material_index = cols[-1] if cols else ci
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _sharpen(bm, sharp)
    return bm


def prim_prism(poly, depth, ci, axis='x', bev=0.0, seg=1, wear=None, side_ci=None, sharp=35.0,
               taper=1.0):
    """Extrude a 2D polygon. axis='x': poly is (z, y) side profile, extruded along x.
    axis='z': poly is (x, y) front profile along z. axis='y': poly is (x, z) plan along y.
    taper scales the +side cap (for wedge shapes)."""
    bm = bmesh.new()

    def P(a, b, s):
        if axis == 'x':
            return (s, b, a)
        if axis == 'z':
            return (a, b, s)
        return (a, s, b)

    # make CCW
    area = 0.0
    for i in range(len(poly)):
        a0, b0 = poly[i]
        a1, b1 = poly[(i + 1) % len(poly)]
        area += a0 * b1 - a1 * b0
    pl = list(poly) if area > 0 else list(reversed(poly))
    cx = sum(p[0] for p in pl) / len(pl)
    cy = sum(p[1] for p in pl) / len(pl)
    lo = [bm.verts.new(P(a, b, -depth / 2)) for a, b in pl]
    hi = [bm.verts.new(P(cx + (a - cx) * taper, cy + (b - cy) * taper, depth / 2)) for a, b in pl]
    f1 = bm.faces.new(lo)
    f2 = bm.faces.new(list(reversed(hi)))
    f1.material_index = ci
    f2.material_index = ci
    m = len(pl)
    for i in range(m):
        j = (i + 1) % m
        f = bm.faces.new((lo[i], hi[i], hi[j], lo[j]))
        f.material_index = side_ci if side_ci is not None else ci
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev > 0:
        _bevel(bm, bev, seg, wear_idx=wear, min_angle=30)
    _sharpen(bm, sharp)
    return bm


def prim_sphere(rx, ry, rz, u, v, ci, sharp=70.0, jitter=0.0, seed=3, hemi=False):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1.0)
    rnd = random.Random(seed)
    if hemi:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0),
                               plane_no=(0, 0, 1), clear_inner=True)
        edges = [e for e in bm.edges if e.is_boundary]
        bmesh.ops.edgeloop_fill(bm, edges=edges)
    for vv in bm.verts:
        j = 1.0 + ((rnd.random() - 0.5) * 2 * jitter if jitter else 0.0)
        x, y, z = vv.co
        vv.co = Vector((x * rx * j, z * ry * j, -y * rz * j))  # blender sphere Z -> game Y
    _paint(bm, ci)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _sharpen(bm, sharp)
    return bm


def prim_torus(R, r, n, m, ci, sharp=70.0, arc=1.0):
    """Ring in the XZ plane around +Y. arc < 1 makes an open arc (handles)."""
    bm = bmesh.new()
    rings = []
    steps = n if arc >= 1.0 else n + 1
    for i in range(steps):
        a = 2 * math.pi * arc * i / n
        c = Vector((math.cos(a), 0, -math.sin(a)))
        ring = []
        for j in range(m):
            b = 2 * math.pi * j / m
            ring.append(bm.verts.new(c * (R + r * math.cos(b)) + Vector((0, r * math.sin(b), 0))))
        rings.append(ring)
    segs = n if arc >= 1.0 else n
    for i in range(segs):
        A = rings[i]
        B = rings[(i + 1) % len(rings)]
        for j in range(m):
            k = (j + 1) % m
            f = bm.faces.new((A[j], B[j], B[k], A[k]))
            f.material_index = ci
    if arc < 1.0:
        bm.faces.new(list(reversed(rings[0]))).material_index = ci
        bm.faces.new(rings[-1]).material_index = ci
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _sharpen(bm, sharp)
    return bm


def simplify_profile(profile, tol):
    """Drop lathe profile points that sit within tol of the line through their neighbours."""
    pts = list(profile)
    changed = True
    while changed and len(pts) > 3:
        changed = False
        for i in range(1, len(pts) - 1):
            a, b, c = Vector((pts[i - 1][0], pts[i - 1][1])), Vector(pts[i]), Vector((pts[i + 1][0], pts[i + 1][1]))
            ab = c - a
            if ab.length < 1e-9:
                continue
            t = max(0.0, min(1.0, (b - a).dot(ab) / ab.length_squared))
            if (a + ab * t - b).length < tol and pts[i][0] > 1e-6:
                del pts[i]
                changed = True
                break
    return pts


# ------------------------------------------------------------------ parts
class Part:
    """One exported mesh. Geometry is in the part's pivot space (game axes)."""

    def __init__(self, fam, name, role='body', hull=None):
        self.fam = fam
        self.name = name
        self.role = role
        self.bm = bmesh.new()
        self.hbm = bmesh.new()
        self.hull_t = fam.hull if hull is None else hull
        self.extras = {}
        self.pre = None      # optional matrix applied to everything added (see frame())

    def frame(self, M=None):
        """Place following primitives in a sub-frame (e.g. a blade swept off-axis); None resets."""
        self.pre = M
        return self

    # -- low level
    def add(self, prim, M=None, hull=True, sym=False, proxy=None):
        """hull=True uses the cheap proxy (unbevelled / simplified) when given;
        hull='full' hulls the exact primitive; hull=False adds no outline."""
        hsrc = prim if (hull == 'full' or proxy is None) else proxy
        if self.pre is not None:
            M = self.pre @ (M if M is not None else Matrix.Identity(4))
        bm_append(self.bm, prim, M)
        if hull:
            bm_append(self.hbm, hsrc, M)
        if sym:
            S = Matrix.Diagonal(Vector((-1, 1, 1, 1)))
            Ms = S @ (M if M is not None else Matrix.Identity(4))
            bm_append(self.bm, prim, Ms)
            if hull:
                bm_append(self.hbm, hsrc, Ms)
        prim.free()
        if proxy is not None:
            proxy.free()
        return self

    def hull_only(self, prim, M=None, sym=False):
        """Outline geometry with no body (e.g. a solid core behind a coil spring)."""
        if self.pre is not None:
            M = self.pre @ (M if M is not None else Matrix.Identity(4))
        bm_append(self.hbm, prim, M)
        if sym:
            bm_append(self.hbm, prim, Matrix.Diagonal(Vector((-1, 1, 1, 1))) @ (M if M is not None else Matrix.Identity(4)))
        prim.free()
        return self

    def c(self, name):
        return self.fam.pal.idx(name)

    def _wear(self, on):
        if not on:
            return None
        pal = self.fam.pal

        def w(i):
            n = pal.names[i]
            if n.endswith('_edge') or n.endswith('_dark') or n.endswith('_hi') or n == 'ink':
                return i
            try:
                return pal.idx(n + '_edge')
            except Exception:
                return i
        return w

    # -- convenience primitives (game space; at/rot place the primitive)
    def box(self, at, size, col, bev=None, seg=1, rot=(0, 0, 0), hull=True, wear=True, taper=None,
            sym=False):
        b = self.fam.bev if bev is None else bev
        p = prim_box(size[0], size[1], size[2], self.c(col), b, seg, taper=taper, wear=self._wear(wear))
        px = prim_box(size[0], size[1], size[2], 0, 0, 1, taper=taper) if hull is True else None
        return self.add(p, M_at(at, rot), hull, sym, px)

    def cyl(self, at, r, h, col, n=10, r2=None, axis='y', bev=None, seg=1, rot=None, hull=True,
            wear=True, caps=True, cap=None, sym=False, phase=0.0):
        b = self.fam.bev if bev is None else bev
        p = prim_cyl(r, r if r2 is None else r2, h, n, self.c(col), b, seg, caps=caps,
                     cap_ci=self.c(cap) if cap else None, wear=self._wear(wear), phase=phase)
        px = prim_cyl(r, r if r2 is None else r2, h, n, 0, 0, 1, caps=caps, phase=phase) if hull is True else None
        R = rot
        if R is None:
            R = {'y': (0, 0, 0), 'x': (0, 0, -math.pi / 2), 'z': (math.pi / 2, 0, 0)}[axis]
        return self.add(p, M_at(at, R), hull, sym, px)

    def lathe(self, at, profile, col, n=10, rot=(0, 0, 0), hull=True, cols=None, sym=False, **kw):
        cc = [self.c(x) for x in cols] if cols else self.c(col)
        if 'face_col' in kw and kw['face_col'] is not None:
            fc = kw['face_col']
            kw['face_col'] = lambda k, a: (self.c(fc(k, a)) if fc(k, a) else None)
        tol = kw.pop('hull_tol', 0.014)
        p = prim_lathe(profile, n, cc, **kw)
        px = None
        if hull is True:
            px = prim_lathe(simplify_profile(profile, tol), n, 0, phase=kw.get('phase', 0.0))
        return self.add(p, M_at(at, rot), hull, sym, px)

    def tube(self, points, r, col, n=6, hull=True, caps=True, radii=None, cols=None, sym=False):
        p = prim_tube(points, r, n, self.c(col), caps=caps, radii=radii,
                      cols=[self.c(x) for x in cols] if cols else None)
        return self.add(p, None, hull, sym)

    def prism(self, at, poly, depth, col, axis='x', bev=None, seg=1, rot=(0, 0, 0), hull=True,
              wear=True, side=None, sym=False, taper=1.0):
        b = self.fam.bev if bev is None else bev
        p = prim_prism(poly, depth, self.c(col), axis=axis, bev=b, seg=seg, wear=self._wear(wear),
                       side_ci=self.c(side) if side else None, taper=taper)
        px = prim_prism(poly, depth, 0, axis=axis, taper=taper) if hull is True else None
        return self.add(p, M_at(at, rot), hull, sym, px)

    def sphere(self, at, r, col, u=8, v=5, rot=(0, 0, 0), hull=True, sym=False, jitter=0.0, seed=3,
               hemi=False):
        rr = r if isinstance(r, (tuple, list)) else (r, r, r)
        p = prim_sphere(rr[0], rr[1], rr[2], u, v, self.c(col), jitter=jitter, seed=seed, hemi=hemi)
        px = prim_sphere(rr[0], rr[1], rr[2], max(5, u - 2), max(3, v - 1), 0, jitter=jitter, seed=seed,
                         hemi=hemi) if hull is True else None
        return self.add(p, M_at(at, rot), hull, sym, px)

    def torus(self, at, R, r, col, n=10, m=4, rot=(0, 0, 0), hull=True, arc=1.0, sym=False):
        p = prim_torus(R, r, n, m, self.c(col), arc=arc)
        return self.add(p, M_at(at, rot), hull, sym)

    def rivet(self, at, normal, r=0.012, col='chrome', h=None):
        """Low dome rivet head (no hull: it sits inside the silhouette)."""
        h = h if h is not None else r * 0.7
        p = prim_cyl(r, r * 0.55, h, 6, self.c(col), 0, 1, caps=True)
        R = look_rot(normal) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        M = Matrix.Translation(Vector(at) + Vector(normal).normalized() * h * 0.35) @ R
        return self.add(p, M, hull=False)

    def rivet_line(self, a, b, normal, count, r=0.012, col='chrome'):
        a, b = Vector(a), Vector(b)
        for i in range(count):
            t = 0.5 if count == 1 else i / (count - 1)
            self.rivet(a.lerp(b, t), normal, r, col)

    def bolt(self, at, normal, r=0.016, col='chrome'):
        """Hex bolt head (the studio's device)."""
        h = r * 0.6
        p = prim_cyl(r, r, h, 6, self.c(col), r * 0.18, 1, caps=True)
        R = look_rot(normal) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        M = Matrix.Translation(Vector(at) + Vector(normal).normalized() * h * 0.45) @ R
        return self.add(p, M, hull=False)

    def tris(self):
        n = tri_count(self.bm)
        return n + tri_count(self.hbm)


# ------------------------------------------------------------------ assets
class Node:
    def __init__(self, name, part=None, at=(0, 0, 0), rot=(0, 0, 0), parent=None, extras=None):
        self.name = name
        self.part = part
        self.at = Vector(at)
        self.rot = Euler(rot, 'YXZ').to_quaternion() if not isinstance(rot, Quaternion) else rot
        self.parent = parent
        self.extras = extras or {}
        self.obj = None

    def matrix(self):
        return Matrix.Translation(self.at) @ self.rot.to_matrix().to_4x4()


class Asset:
    """A root empty with part nodes (mesh instances) and socket empties."""

    def __init__(self, fam, name, budget=None):
        self.fam = fam
        self.name = name
        self.budget = budget
        self.nodes = []
        self.root = Node(name)
        self.parts = []
        self.actions = []
        self.extras = {}

    def part(self, short, role='body', hull=None):
        p = Part(self.fam, self.name + '_' + short, role, hull)
        p.short = short
        self.parts.append(p)
        return p

    def place(self, part, at=(0, 0, 0), rot=(0, 0, 0), index=0, parent=None, name=None):
        nm = name or (part.name if index == 0 else '%s_%d' % (part.name, index))
        n = Node(nm, part, at, rot, parent or self.root, {'role': part.role, 'part': part.short})
        self.nodes.append(n)
        return n

    def socket(self, short, at, rot=(0, 0, 0), parent=None):
        n = Node(self.name + '_' + short, None, at, rot, parent or self.root, {'socket': short})
        self.nodes.append(n)
        return n

    def node(self, name):
        for n in self.nodes:
            if n.name == name:
                return n
        raise KeyError(name)

    def world(self, n):
        M = n.matrix()
        p = n.parent
        while p is not None and p is not self.root:
            M = p.matrix() @ M
            p = p.parent
        return M

    def tris(self):
        t = 0
        for n in self.nodes:
            if n.part is not None:
                t += n.part.tris()
        return t

    def breakdown(self):
        cnt = {}
        for n in self.nodes:
            if n.part is not None:
                cnt[id(n.part)] = cnt.get(id(n.part), 0) + 1
        out = []
        for p in self.parts:
            k = cnt.get(id(p), 0)
            out.append('%s %d+%d%s' % (p.short, tri_count(p.bm), tri_count(p.hbm), (' x%d' % k) if k > 1 else ''))
        return ', '.join(out)

    def attach(self, child, parent, mode='rigid'):
        """child node follows parent's action motion ('rigid' or 'translate')."""
        if not hasattr(self, 'attach_map'):
            self.attach_map = {}
        self.attach_map[child.name] = (parent.name, mode)

    def action(self, short, length, fn, step=1, loop=False):
        """fn(t) -> {node_name: (dloc, drot_euler_xyz)}; deltas in the node's rest frame."""
        self.actions.append((self.name.split('_', 1)[-1] + '_' + short, length, fn, step, loop))


class Family:
    def __init__(self, name, glb_name, hull, bev, ao_dist):
        self.name = name
        self.glb_name = glb_name
        self.hull = hull
        self.bev = bev
        self.ao_dist = ao_dist
        self.frame_step = 1   # exporter sampling step (frames at 30 fps)
        self.pal = Palette(name)
        self.assets = []

    def asset(self, name, budget=None):
        a = Asset(self, name, budget)
        self.assets.append(a)
        return a


# ------------------------------------------------------------------ baking
_DIRS = None


def _hemi_dirs(n=16):
    global _DIRS
    if _DIRS is None:
        out = []
        g = math.pi * (3 - math.sqrt(5))
        for i in range(n):
            z = 1 - (i + 0.5) / n          # cosine-ish spread over the hemisphere
            r = math.sqrt(max(0.0, 1 - z * z))
            a = g * i
            out.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        _DIRS = out
    return _DIRS


def bake_ao(asset):
    """2-step posterised AO per vertex over the asset at rest pose."""
    verts, polys = [], []
    for n in asset.nodes:
        if n.part is None:
            continue
        M = asset.world(n)
        base = len(verts)
        bm = n.part.bm
        bm.verts.index_update()
        verts.extend([M @ v.co for v in bm.verts])
        polys.extend([[base + v.index for v in f.verts] for f in bm.faces])
    if not polys:
        return
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)
    dist = asset.fam.ao_dist
    dirs = _hemi_dirs()
    done = set()
    for n in asset.nodes:
        p = n.part
        if p is None or id(p) in done:
            continue
        done.add(id(p))
        M = asset.world(n)
        R = M.to_3x3().normalized()
        p.bm.normal_update()
        ao = {}
        for v in p.bm.verts:
            nrm = (R @ v.normal).normalized()
            if nrm.length < 0.5:
                ao[v.index] = 1.0
                continue
            o = M @ v.co + nrm * 0.0015
            rot = nrm.to_track_quat('Z', 'Y')
            hits = 0
            for d in dirs:
                loc, _, _, _ = tree.ray_cast(o, rot @ d, dist)
                if loc is not None:
                    hits += 1
            occ = hits / len(dirs)
            ao[v.index] = 1.0 if occ < 0.42 else 0.8
        p.ao = ao


def build_hull(part):
    hb = part.hbm
    if not hb.faces or part.hull_t <= 0:
        return
    hb.normal_update()
    t = part.hull_t
    for v in hb.verts:
        sf = min(max(v.calc_shell_factor(), 1.0), 1.8)
        v.co = v.co + v.normal * t * sf
    bmesh.ops.reverse_faces(hb, faces=hb.faces)
    for f in hb.faces:
        f.material_index = HULL_IDX
        f.smooth = True
    for e in hb.edges:
        e.smooth = True


# ------------------------------------------------------------------ writing
def write_mesh(part):
    """Part bmesh (game space) -> Blender mesh with palette UVs and AO colours."""
    fam = part.fam
    bm = bmesh.new()
    part.bm.verts.index_update()
    ao = getattr(part, 'ao', {})
    vmap = bm_append(bm, part.bm)
    body_ao = {vmap[v]: ao.get(v.index, 1.0) for v in part.bm.verts}
    build_hull(part)
    hmap = bm_append(bm, part.hbm)
    hull_verts = set(hmap.values())
    bm.transform(M_G2B)
    bm.verts.index_update()
    me = bpy.data.meshes.new(part.name)
    bm.to_mesh(me)
    # per-vertex colour: AO in rgb, alpha 0 on the hull
    col = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
    vals = [0.0] * (len(me.vertices) * 4)
    for v in bm.verts:
        if v in hull_verts:
            c = (1.0, 1.0, 1.0, 0.0)
        else:
            a = body_ao.get(v, 1.0)
            c = (a, a, a, 1.0)
        vals[v.index * 4:v.index * 4 + 4] = c
    col.data.foreach_set('color', vals)
    try:
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = 0
    except Exception:
        pass
    uv = me.uv_layers.new(name='UVMap')
    uvs = [0.0] * (len(me.loops) * 2)
    for poly in me.polygons:
        mi = poly.material_index
        cell = 0 if mi == HULL_IDX else mi
        u, w = fam.pal.uv(cell)
        for li in poly.loop_indices:
            uvs[li * 2] = u
            uvs[li * 2 + 1] = w
    uv.data.foreach_set('uv', uvs)
    for poly in me.polygons:
        poly.material_index = 0
    me.materials.append(fam.pal.mat)
    bm.free()
    return me


def g2b(M):
    return M_G2B @ M @ M_B2G


def realize(fam, asset, coll):
    meshes = {}
    root = bpy.data.objects.new(asset.name, None)
    coll.objects.link(root)
    root.empty_display_size = 0.2
    for k, v in asset.extras.items():
        root[k] = v
    asset.root.obj = root
    for p in asset.parts:
        meshes[id(p)] = write_mesh(p)
    for n in asset.nodes:
        data = meshes[id(n.part)] if n.part is not None else None
        o = bpy.data.objects.new(n.name, data)
        coll.objects.link(o)
        if data is None:
            o.empty_display_size = 0.05
        n.obj = o
    for n in asset.nodes:
        n.obj.parent = n.parent.obj
        n.obj.matrix_parent_inverse = Matrix.Identity(4)
        n.obj.rotation_mode = 'QUATERNION'
        n.obj.matrix_basis = g2b(n.matrix())
        for k, v in n.extras.items():
            n.obj[k] = v
    return root


def bake_actions(asset):
    byname = {n.name: n for n in asset.nodes}
    for (aname, length, fn, step, loop) in asset.actions:
        act = bpy.data.actions.new(aname)
        frames = max(1, int(round(length * FPS)))
        slots = {}
        prevq = {}
        touched = set()
        samples = list(range(0, frames + 1, step))
        if samples[-1] != frames:
            samples.append(frames)
        attach = getattr(asset, 'attach_map', {})
        for f in samples:
            t = f / FPS
            pose = fn(t)
            mats = {}
            for nm, (dl, dr) in pose.items():
                if nm not in byname:
                    raise KeyError('%s: no node %s' % (aname, nm))
                n = byname[nm]
                # dloc is in the parent (asset) frame, drot in the node's own rest frame
                mats[nm] = Matrix.Translation(Vector(dl)) @ n.matrix() @ Euler(dr, 'YXZ').to_matrix().to_4x4()
            # attached parts ride on their parent's motion (rigidly, or translation only)
            for ch, (par, mode) in attach.items():
                if par not in mats:
                    continue
                delta = mats[par] @ byname[par].matrix().inverted()
                if mode == 'translate':
                    delta = Matrix.Translation(delta.to_translation())
                mats[ch] = delta @ mats.get(ch, byname[ch].matrix())
            for nm, Mg in mats.items():
                n = byname[nm]
                o = n.obj
                if nm not in slots:
                    ad = o.animation_data_create()
                    slot = act.slots.new(id_type='OBJECT', name=o.name)
                    ad.action = act
                    ad.action_slot = slot
                    slots[nm] = slot
                    touched.add(nm)
                Mb = g2b(Mg)
                loc, q, sc = Mb.decompose()
                if nm in prevq:
                    q.make_compatible(prevq[nm])
                prevq[nm] = q
                o.location = loc
                o.rotation_quaternion = q
                o.keyframe_insert('location', frame=f)
                o.keyframe_insert('rotation_quaternion', frame=f)
        for nm in touched:
            o = byname[nm].obj
            ad = o.animation_data
            tr = ad.nla_tracks.new()
            tr.name = aname
            # muted so the scene's current frame never bakes an action pose into the
            # exported rest transforms; the exporter still writes every track's action
            tr.mute = True
            st = tr.strips.new(aname, 0, act)
            try:
                st.action_slot = ad.action_slot
            except Exception:
                pass
            ad.action = None
        # restore rest transforms
        for nm in touched:
            n = byname[nm]
            n.obj.matrix_basis = g2b(n.matrix())


def export_family(fam, out_dir, report):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    coll = sc.collection
    os.makedirs(out_dir, exist_ok=True)
    pal_dir = os.path.join(out_dir, 'palettes')
    os.makedirs(pal_dir, exist_ok=True)
    # palette cells for every name used (edge variants were added while building)
    fam.pal.save(os.path.join(pal_dir, fam.name + '.png'))
    fam.pal.material()
    for a in fam.assets:
        bake_ao(a)
    roots = []
    for a in fam.assets:
        roots.append(realize(fam, a, coll))
        bake_actions(a)
        t = a.tris()
        report.append((a.name, t, a.budget, a.breakdown()))
    raw = os.path.join(out_dir, fam.glb_name.replace('.glb', '.raw.glb'))
    for o in bpy.data.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=raw, export_format='GLB', use_selection=True, export_yup=True,
        export_apply=True, export_texcoords=True, export_normals=True, export_tangents=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_cameras=False,
        export_lights=False, export_extras=True, export_animations=True,
        export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=getattr(fam, 'frame_step', 1),
        export_optimize_animation_size=True, export_image_format='AUTO',
        export_materials='EXPORT')
    return raw
