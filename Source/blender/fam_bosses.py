"""
fps-bosses.glb: Skimmer, Dumpster Tank, Cart Colossus, Compactor Prime
(brief 3.2, 5.8). Faceless and hornless: antennae, exhaust stacks, crane arms
and cart handles only. Each boss is a root BOSS_<ID> with named moving parts
pivoted exactly where src/game/bosses.js and bosmodels.animate() expect them:

  skimmer   Base Shell Lid Core Hose0 Hose1 Nozzle0 Nozzle1 Chair0 Chair1
  tank      Base WheelL WheelR Shell Lid Core Stack0 Stack1 Stack2 Mortar
  colossus  Base Shell Core ArmL ArmR WheelL WheelR Basket
  compactor Base LegL LegR Shell Core Crusher Magnet Coil Antenna

Sockets: BOSS_<ID>_CORE (weak point centre). Each boss also carries an
<ID>_Idle action (2 s loop) for previews; in game the boss AI poses parts.
"""
import math
from inklib import Family

PI = math.pi
TAU = 2 * PI


# ------------------------------------------------------------------ kits-builder style helpers
def bx(p, x0, y0, z0, x1, y1, z1, col, bev=0.0, hull=True, wear=True, seg=1):
    lo = (min(x0, x1), min(y0, y1), min(z0, z1))
    hi = (max(x0, x1), max(y0, y1), max(z0, z1))
    p.box(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2),
          (hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), col, bev=bev, hull=hull, wear=wear, seg=seg)


def beam(p, a, b, r0, r1, n, col, hull=True, caps=True):
    p.tube([a, b], r0, col, n=n, hull=hull, caps=caps, radii=[r0, r1])


def cyl(p, cx, y0, cz, r0, r1, h, n, col, bev=0.0, hull=True, caps=True, wear=True):
    p.cyl((cx, y0 + h / 2, cz), r0, h, col, n=n, r2=r1, bev=bev, hull=hull, caps=caps, wear=wear)


def xcyl(p, x0, x1, y, z, r, n, col, bev=0.0, hull=True):
    p.cyl(((x0 + x1) / 2, y, z), r, abs(x1 - x0), col, n=n, axis='x', bev=bev, hull=hull)


def zcyl(p, x, y, z0, z1, r, n, col, bev=0.0, hull=True, r2=None):
    p.cyl((x, y, (z0 + z1) / 2), r, abs(z1 - z0), col, n=n, r2=r2, axis='z', bev=bev, hull=hull)


def ell(p, cx, cy, cz, rx, ry, rz, u, v, col, dome=False, hull=True, jitter=0.0, seed=3):
    p.sphere((cx, cy, cz), (rx, ry, rz), col, u=u, v=v, hemi=dome, hull=hull, jitter=jitter, seed=seed)


def tor(p, cx, cy, cz, R, r, u, v, col, plane='y', hull=True, arc=1.0, rot=None):
    R_ = rot or {'y': (0, 0, 0), 'z': (PI / 2, 0, 0), 'x': (0, 0, PI / 2)}[plane]
    p.torus((cx, cy, cz), R, r, col, n=u, m=v, rot=R_, hull=hull, arc=arc)


def rivet_line(p, a, b, normal, n, r=0.022, col='chrome'):
    p.rivet_line(a, b, normal, n, r=r, col=col)


def hazard(p, x0, x1, y0, y1, z, n, normal_z=1, thick=0.012):
    """Amber/Ink diagonal hazard band on a +Z (or -Z) face."""
    bx(p, x0, y0, z - thick * normal_z * 0.5, x1, y1, z + thick * normal_z * 0.5, 'ink', hull=False, wear=False)
    w = (x1 - x0) / n
    for i in range(n):
        if i % 2:
            continue
        cx = x0 + (i + 0.5) * w
        p.box((cx, (y0 + y1) / 2, z + thick * normal_z), (w * 0.9, (y1 - y0) * 1.05, thick), 'amber', bev=0.0,
              hull=False, wear=False, rot=(0, 0, 0.55))


def osc(t, period, ph=0.0):
    return math.sin(TAU * (t / period + ph))


# ------------------------------------------------------------------ skimmer
def skimmer(fam):
    A = fam.asset('BOSS_SKIMMER', budget=20000)
    base = A.part('Base')
    # pool-cleaner tub: rounded stadium hull, rubber bumper, racing stripes, scrub rollers
    stad = []
    for i in range(9):
        a = -PI / 2 + PI * i / 8
        stad.append((1.05 + 0.42 * math.cos(a), 0.0 + 0.95 * math.sin(a) * 1.0))
    for i in range(9):
        a = PI / 2 + PI * i / 8
        stad.append((-1.05 + 0.42 * math.cos(a), 0.95 * math.sin(a)))
    base.prism((0, 0.2, 0), stad, 0.3, 'paper', axis='y', bev=0.06, seg=2, side='paper')
    base.prism((0, 0.08, 0), [(x * 1.03, z * 1.05) for (x, z) in stad], 0.1, 'rubber', axis='y', bev=0.03)
    for zz in (-0.62, 0.62):
        bx(base, -1.4, 0.18, zz - 0.09, 1.4, 0.36, zz + 0.09, 'teal', hull=False, wear=False)
    bx(base, -1.42, 0.33, -0.98, 1.42, 0.37, -0.9, 'teal', hull=False, wear=False)
    for zz in (-0.72, 0.72):
        xcyl(base, -1.3, 1.3, 0.1, zz, 0.11, 10, 'gunmetal')
        for k in range(6):
            x = -1.1 + k * 0.44
            xcyl(base, x - 0.08, x + 0.08, 0.1, zz, 0.125, 10, 'mint', hull=False)
    xcyl(base, -1.0, 1.0, 0.12, 1.02, 0.12, 10, 'sky', hull=True)
    for k in range(9):
        x = -0.9 + k * 0.225
        bx(base, x - 0.02, 0.0, 1.0, x + 0.02, 0.12, 1.16, 'teal_dark', hull=False, wear=False)
    for (x, z) in ((-1.15, 0.0), (1.15, 0.0)):
        cyl(base, x, 0.35, z - 0.35, 0.16, 0.16, 0.1, 10, 'gunmetal', bev=0.02)
        cyl(base, x, 0.35, z + 0.35, 0.16, 0.16, 0.1, 10, 'gunmetal', bev=0.02)
        cyl(base, x, 0.44, z - 0.35, 0.08, 0.08, 0.03, 8, 'amber', hull=False, wear=False)
        cyl(base, x, 0.44, z + 0.35, 0.08, 0.08, 0.03, 8, 'amber', hull=False, wear=False)
    rivet_line(base, (-1.2, 0.3, 0.97), (1.2, 0.3, 0.97), (0, 0, 1), 8)
    rivet_line(base, (-1.2, 0.3, -0.97), (1.2, 0.3, -0.97), (0, 0, -1), 8)
    # chrome pool-ladder handrails bent over the back
    for x in (-0.45, 0.45):
        pts = []
        for k in range(7):
            a = PI * k / 6
            pts.append((x, 0.36 + 0.55 * math.sin(a), -0.6 - 0.45 * math.cos(a) * 0.9 - 0.25))
        base.tube(pts, 0.04, 'chrome', n=6)
    for y in (0.5, 0.7):
        bx(base, -0.45, y - 0.02, -1.33, 0.45, y + 0.02, -1.23, 'chrome', hull=True)
    # inflatable float ring hung on the side
    tor(base, 1.48, 0.42, 0.0, 0.3, 0.11, 12, 6, 'bubblegum', plane='x')
    for k in range(4):
        a = k * PI / 2 + PI / 4
        base.box((1.53, 0.42 + 0.3 * math.sin(a), 0.3 * math.cos(a)), (0.08, 0.14, 0.14), 'paper', bev=0.0,
                 hull=False, wear=False)
    shell = A.part('Shell')
    # pump drum: tangerine housing, bands, vent fins, hose flanges, pressure gauge
    shell.lathe((0, 0, 0), [(0.56, 0.0), (0.62, 0.04), (0.62, 0.86), (0.6, 0.92), (0.54, 0.92)], None, n=20,
                cols=['tangerine_dark', 'tangerine', 'tangerine_edge', 'tangerine_dark'], phase=0.05)
    for y, c in ((0.35, 'paper'), (0.72, 'teal')):
        shell.lathe((0, 0, 0), [(0.635, y), (0.64, y + 0.035), (0.635, y + 0.07)], None, n=20, cols=[c, c],
                    hull=False, phase=0.05)
    for i in range(12):
        a = i * TAU / 12
        if abs(math.cos(a)) > 0.9:
            continue
        x, z = math.cos(a) * 0.63, math.sin(a) * 0.63
        shell.box((x, 0.57, z), (0.07, 0.16, 0.05), 'gunmetal', bev=0.01, hull=False, rot=(0, -a, 0))
    for s in (-1, 1):
        shell.cyl((0.64 * s, 0.28, 0.0), 0.15, 0.08, 'gunmetal', n=12, axis='x', bev=0.02)
        for k in range(6):
            a = k * TAU / 6
            shell.bolt((0.69 * s, 0.28 + 0.11 * math.sin(a), 0.11 * math.cos(a)), (s, 0, 0), 0.018)
    shell.cyl((0.0, 0.55, 0.64), 0.16, 0.06, 'gunmetal', n=12, axis='z', bev=0.015)
    shell.cyl((0.0, 0.55, 0.675), 0.13, 0.012, 'paper', n=12, axis='z', bev=0.0, hull=False, wear=False)
    shell.box((0.04, 0.58, 0.685), (0.11, 0.018, 0.01), 'red', bev=0.0, hull=False, wear=False, rot=(0, 0, 0.6))
    for k in range(5):
        a = -0.9 + k * 0.45
        shell.box((0.1 * math.sin(a), 0.55 + 0.1 * math.cos(a), 0.684), (0.012, 0.03, 0.006), 'ink', bev=0.0,
                  hull=False, wear=False, rot=(0, 0, -a))
    for i in range(8):
        a = i * TAU / 8 + 0.2
        shell.rivet((math.cos(a) * 0.625, 0.88, math.sin(a) * 0.625), (math.cos(a), 0, math.sin(a)), 0.02)
    lid = A.part('Lid', 'lid')
    lid.sphere((0, 0, 0.6), (0.66, 0.22, 0.62), 'teal', u=20, v=10, hemi=True)
    lid.lathe((0, 0, 0.6), [(0.66, -0.02), (0.69, 0.01), (0.66, 0.04)], None, n=20, cols=['teal_dark', 'teal_dark'])
    lid.box((0, 0.2, 0.6), (0.5, 0.06, 0.12), 'paper', bev=0.03)
    lid.box((0, 0.25, 0.6), (0.36, 0.05, 0.06), 'paper', bev=0.02)
    for k in range(10):
        a = k * TAU / 10
        lid.rivet((0.62 * math.cos(a), 0.035, 0.6 + 0.58 * math.sin(a)), (math.cos(a), 0.3, math.sin(a)), 0.018)
    cyl(lid, -0.25, -0.02, 0.0, 0.05, 0.05, 0.08, 8, 'gunmetal')
    cyl(lid, 0.25, -0.02, 0.0, 0.05, 0.05, 0.08, 8, 'gunmetal')
    core = A.part('Core', 'core')
    ell(core, 0, 0.55, 0, 0.38, 0.38, 0.38, 14, 9, 'gold')
    ell(core, 0.12, 0.68, 0.22, 0.09, 0.07, 0.06, 6, 4, 'gold_hi', hull=False)
    tor(core, 0, 0.55, 0, 0.42, 0.035, 18, 4, 'amber', plane='y')
    for k in range(4):
        a = k * PI / 4
        core.torus((0, 0.55, 0), 0.4, 0.018, 'gunmetal', n=14, m=3, rot=(PI / 2, a, 0), hull=False)
    hoses = []
    for side in (1, -1):
        h = A.part('Hose%d' % (0 if side > 0 else 1))
        P0, P3, C = (0, 0, 0), (1.6 * side, -0.5, 1.3), (1.0 * side, 0.15, 0.3)
        pts = []
        n = 16
        for i in range(n + 1):
            t = i / n
            u = 1 - t
            pts.append(tuple(u * u * P0[k] + 2 * u * t * C[k] + t * t * P3[k] for k in range(3)))
        h.tube(pts, 0.085, 'teal', n=8, cols=['teal' if (i // 2) % 2 == 0 else 'teal_edge' for i in range(n)])
        for i in range(2, n, 3):
            p = pts[i]
            d = [pts[i + 1][k] - pts[i - 1][k] for k in range(3)]
            from inklib import look_rot, prim_torus
            from mathutils import Matrix, Vector
            R = look_rot(d) @ Matrix.Rotation(PI / 2, 4, 'X')
            h.add(prim_torus(0.1, 0.025, 10, 4, h.c('gunmetal')), Matrix.Translation(Vector(p)) @ R, hull=False)
        hoses.append(h)
    nozzles = []
    for side in (1, -1):
        nz = A.part('Nozzle%d' % (0 if side > 0 else 1))
        zcyl(nz, 0, 0, -0.05, 0.12, 0.12, 12, 'gunmetal', bev=0.015)
        zcyl(nz, 0, 0, 0.12, 0.3, 0.1, 12, 'gold', r2=0.07, bev=0.01)
        zcyl(nz, 0, 0, 0.28, 0.36, 0.085, 12, 'amber', bev=0.01)
        nz.cyl((0, 0, 0.362), 0.05, 0.006, 'ink', n=10, axis='z', bev=0.0, hull=False, wear=False)
        for k in range(4):
            a = k * PI / 2 + PI / 4
            nz.box((0.12 * math.cos(a), 0.12 * math.sin(a), 0.02), (0.03, 0.03, 0.14), 'gunmetal', bev=0.01,
                   rot=(0, 0, a))
        nozzles.append(nz)
    chair = A.part('Chair0')

    def lounge(p):
        # folded lounge chair: chrome tube frame, striped fabric slats, armrests
        fr = [(-0.3, 0.0, -0.45), (-0.3, 0.1, 0.45), (-0.3, 0.98, 0.05), (-0.3, 0.1, -0.05)]
        for x in (-0.3, 0.3):
            p.tube([(x, 0.0, -0.45), (x, 0.12, 0.45)], 0.025, 'chrome', n=6)
            p.tube([(x, 0.12, 0.0), (x, 0.98, -0.06)], 0.025, 'chrome', n=6)
            p.tube([(x, 0.0, 0.35), (x, 0.45, 0.25)], 0.022, 'chrome', n=6)
        for k in range(6):
            z = -0.38 + k * 0.15
            p.box((0, 0.025 + (z + 0.45) * 0.13, z), (0.58, 0.03, 0.12), 'teal' if k % 2 else 'sand', bev=0.01)
        for k in range(5):
            y = 0.22 + k * 0.16
            p.box((0, y, -0.02 - (y - 0.12) * 0.07), (0.58, 0.13, 0.03), 'teal' if k % 2 else 'sand', bev=0.01)
        p.box((0, 0.98, -0.07), (0.66, 0.05, 0.05), 'chrome', bev=0.01)
    lounge(chair)
    chair1 = A.part('Chair1')
    lounge(chair1)
    A.place(base)
    A.place(shell, (0, 0.32, 0))
    lid_n = A.place(lid, (0, 1.24, -0.6))
    core_n = A.place(core, (0, 0.32, 0))
    h0 = A.place(hoses[0], (0.62, 0.6, 0))
    h1 = A.place(hoses[1], (-0.62, 0.6, 0))
    A.place(nozzles[0], (2.22, 0.1, 1.3))
    A.place(nozzles[1], (-2.22, 0.1, 1.3))
    A.place(chair, (2.0, 0, -0.45))
    A.place(chair1, (-2.0, 0, -0.45))
    A.socket('CORE', (0, 0.87, 0))

    def idle(t):
        return {lid_n.name: ((0, 0, 0), (-0.06 * max(0, osc(t, 2.0)), 0, 0)),
                h0.name: ((0, 0, 0), (0, 0.04 * osc(t, 2.0), 0)), h1.name: ((0, 0, 0), (0, 0.04 * osc(t, 2.0, 0.3), 0)),
                core_n.name: ((0, 0.02 * osc(t, 1.0), 0), (0, 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=2)


# ------------------------------------------------------------------ dumpster tank
def tank(fam):
    A = fam.asset('BOSS_TANK', budget=20000)
    base = A.part('Base')
    bx(base, -1.15, 0.5, -2.0, 1.15, 0.85, 2.0, 'gunmetal', bev=0.05)
    for s in (-1, 1):
        x0, x1 = (1.12, 1.42) if s > 0 else (-1.42, -1.12)
        # track run: stadium in (z, y), links painted, road wheels
        stad = []
        for i in range(7):
            a = -PI / 2 + PI * i / 6
            stad.append((1.95 + 0.36 * math.cos(a), 0.36 + 0.36 * math.sin(a)))
        for i in range(7):
            a = PI / 2 + PI * i / 6
            stad.append((-1.95 + 0.36 * math.cos(a), 0.36 + 0.36 * math.sin(a)))
        base.prism(((x0 + x1) / 2, 0, 0), stad, 0.3, 'rubber', axis='x', bev=0.04, side='rubber')
        for k in range(16):
            z = -2.1 + k * 0.28
            bx(base, x0 - 0.01, 0.7, z - 0.06, x1 + 0.01, 0.75, z + 0.06, 'midsteel', bev=0.01, hull=False)
            bx(base, x0 - 0.01, -0.03, z - 0.06, x1 + 0.01, 0.02, z + 0.06, 'midsteel', bev=0.0, hull=False)
        for z in (-1.3, -0.45, 0.4, 1.25):
            base.cyl((x1 + 0.02 if s > 0 else x0 - 0.02, 0.32, z), 0.25, 0.06, 'gunmetal', n=12, axis='x', bev=0.02,
                     hull=False)
            base.cyl((x1 + 0.055 if s > 0 else x0 - 0.055, 0.32, z), 0.11, 0.03, 'amber', n=8, axis='x', bev=0.0,
                     hull=False, wear=False)
        # side skirt with hazard band
        bx(base, x0 - 0.04, 0.52, -2.05, x1 + 0.04, 0.68, 2.05, 'dump_dark', bev=0.02)
        for k in range(10):
            z = -1.9 + k * 0.42
            base.box(((x1 + 0.05) if s > 0 else (x0 - 0.05), 0.6, z), (0.012, 0.12, 0.18), 'amber', bev=0.0,
                     hull=False, wear=False, rot=(0.6, 0, 0))
    base.box((0, 0.62, 2.03), (2.3, 0.08, 0.04), 'tangerine', bev=0.0, hull=False)
    for x in (-0.7, 0.7):
        base.tube([(x, 0.55, -2.0), (x, 0.4, -2.25), (x + 0.1, 0.45, -2.3)], 0.05, 'gunmetal', n=6)
    shell = A.part('Shell')
    # dumpster body: open top, ribbed walls, fork pockets, rim lip, rust, corner caps
    bx(shell, -1.0, 0.85, 1.78, 1.0, 2.2, 1.9, 'dump', bev=0.05, seg=2)
    bx(shell, -1.0, 0.85, -1.9, 1.0, 2.2, -1.78, 'dump', bev=0.05, seg=2)
    bx(shell, -1.0, 0.85, -1.9, -0.88, 2.2, 1.9, 'dump', bev=0.05, seg=2)
    bx(shell, 0.88, 0.85, -1.9, 1.0, 2.2, 1.9, 'dump', bev=0.05, seg=2)
    bx(shell, -0.9, 0.82, -1.78, 0.9, 0.95, 1.78, 'gunmetal')
    bx(shell, -1.05, 2.16, -1.95, 1.05, 2.26, 1.95, 'dump_dark', bev=0.03)
    for z in (-1.6, -1.2, -0.8, -0.4, 0.0, 0.4, 0.8, 1.2, 1.6):
        bx(shell, -1.05, 0.95, z - 0.04, -1.0, 2.1, z + 0.04, 'dump_edge', bev=0.01, hull=False)
        bx(shell, 1.0, 0.95, z - 0.04, 1.05, 2.1, z + 0.04, 'dump_edge', bev=0.01, hull=False)
    for x in (-0.55, 0.55):
        bx(shell, x - 0.2, 1.1, 1.88, x + 0.2, 1.32, 2.02, 'gunmetal', bev=0.02)
        bx(shell, x - 0.15, 1.14, 2.0, x + 0.15, 1.28, 2.025, 'ink', hull=False, wear=False)
    for (x, z) in ((-1.0, -1.9), (1.0, -1.9), (-1.0, 1.9), (1.0, 1.9)):
        bx(shell, x - 0.08, 0.85, z - 0.08, x + 0.08, 2.24, z + 0.08, 'gunmetal', bev=0.02)
    bx(shell, -1.035, 1.45, -1.5, -1.03, 1.75, -0.6, 'rust', hull=False, wear=False)
    bx(shell, 1.03, 1.2, 0.3, 1.035, 1.45, 1.1, 'rust', hull=False, wear=False)
    hazard(shell, -0.95, 0.95, 1.6, 1.78, 1.905, 10)
    rivet_line(shell, (-0.9, 2.08, 1.91), (0.9, 2.08, 1.91), (0, 0, 1), 9)
    rivet_line(shell, (-0.9, 2.08, -1.91), (0.9, 2.08, -1.91), (0, 0, -1), 9)
    for z in (-1.4, 0.0, 1.4):
        shell.bolt((1.06, 1.9, z), (1, 0, 0), 0.035)
        shell.bolt((-1.06, 1.9, z), (-1, 0, 0), 0.035)
    lid = A.part('Lid', 'lid')
    bx(lid, -1.04, 0, 0, 1.04, 0.1, 3.84, 'dump', bev=0.03)
    for k in range(5):
        z = 0.4 + k * 0.75
        bx(lid, -0.98, 0.1, z - 0.08, 0.98, 0.16, z + 0.08, 'dump_edge', bev=0.02, hull=False)
    bx(lid, -0.5, 0.1, 1.5, 0.5, 0.24, 2.3, 'gunmetal', bev=0.03)
    bx(lid, -0.35, 0.24, 1.75, 0.35, 0.3, 2.05, 'amber', bev=0.02)
    xcyl(lid, -1.0, 1.0, 0.0, 0.0, 0.06, 8, 'gunmetal')
    core = A.part('Core', 'core')
    bx(core, -0.6, 1.2, -0.7, 0.6, 1.8, 0.7, 'amber', bev=0.08, seg=2)
    bx(core, -0.66, 1.5, -0.76, 0.66, 1.56, 0.76, 'tangerine')
    for k in range(5):
        x = -0.48 + k * 0.24
        bx(core, x - 0.03, 1.2, 0.69, x + 0.03, 1.8, 0.74, 'ink', hull=False, wear=False)
    ell(core, 0, 1.8, 0, 0.45, 0.12, 0.5, 10, 4, 'gold_hi', dome=True, hull=False)
    stack = A.part('Stack0', 'stack')

    def stack_geo(p):
        cyl(p, 0, 0, 0, 0.24, 0.24, 0.14, 12, 'gunmetal', bev=0.03)
        cyl(p, 0, 0.12, 0, 0.17, 0.14, 2.3, 12, 'gunmetal')
        for y, c in ((0.8, 'tangerine'), (1.25, 'midsteel'), (1.7, 'tangerine')):
            cyl(p, 0, y, 0, 0.19, 0.18, 0.12, 12, c, bev=0.02, hull=False)
        p.tube([(0, 2.4, 0), (0, 2.55, -0.05), (0, 2.62, -0.2)], 0.15, 'gunmetal', n=12)
        p.box((0, 2.72, -0.28), (0.36, 0.04, 0.34), 'midsteel', bev=0.015, rot=(-0.4, 0, 0))
        cyl(p, 0, 2.35, 0, 0.18, 0.18, 0.06, 12, 'amber', hull=False, wear=False)
    stack_geo(stack)
    stacks = [stack]
    for i in (1, 2):
        s2 = A.part('Stack%d' % i, 'stack')
        stack_geo(s2)
        stacks.append(s2)
    mort = A.part('Mortar')
    cyl(mort, 0, -0.14, -0.2, 0.32, 0.32, 0.24, 14, 'gunmetal', bev=0.03)
    zcyl(mort, 0, 0, 0.0, 1.7, 0.22, 14, 'gunmetal', bev=0.02, r2=0.19)
    zcyl(mort, 0, 0, 1.5, 1.72, 0.23, 14, 'tangerine', bev=0.02)
    mort.cyl((0, 0, 1.722), 0.16, 0.006, 'ink', n=12, axis='z', bev=0.0, hull=False, wear=False)
    for k in range(3):
        zcyl(mort, 0, 0, 0.35 + k * 0.32, 0.45 + k * 0.32, 0.235, 14, 'midsteel', bev=0.01, hull=False)
    for x in (-0.25, 0.25):
        mort.tube([(x, -0.1, -0.1), (x, -0.05, 0.6)], 0.045, 'chrome', n=6)
    sprk = A.part('WheelL', 'leg')

    def sprocket(p):
        xcyl(p, -0.12, 0.12, 0, 0, 0.32, 16, 'gunmetal', bev=0.02)
        xcyl(p, -0.13, 0.13, 0, 0, 0.12, 8, 'chrome')
        for k in range(10):
            a = k * TAU / 10
            p.box((0, 0.34 * math.sin(a), 0.34 * math.cos(a)), (0.2, 0.07, 0.07), 'midsteel', bev=0.01, hull=False,
                  rot=(a, 0, 0))
    sprocket(sprk)
    sprR = A.part('WheelR', 'leg')
    sprocket(sprR)
    A.place(base)
    wl = A.place(sprk, (-1.26, 0.4, 2.0))
    wr = A.place(sprR, (1.26, 0.4, 2.0))
    A.place(shell)
    A.place(lid, (0, 2.2, -1.9))
    A.place(core)
    sn = [A.place(stacks[i], (x, 0.85, -2.05)) for i, x in enumerate((-0.62, 0.0, 0.62))]
    mn = A.place(mort, (0, 0.95, 2.05), (-0.5, 0, 0))
    A.socket('CORE', (0, 1.55, 0))

    def idle(t):
        p = {wl.name: ((0, 0, 0), (TAU * t / 2, 0, 0)), wr.name: ((0, 0, 0), (TAU * t / 2, 0, 0)),
             mn.name: ((0, 0, 0), (-0.1 * (0.5 + 0.5 * osc(t, 2.0)), 0, 0))}
        for i, n in enumerate(sn):
            p[n.name] = ((0, 0, 0), (0.02 * osc(t, 0.5, i * 0.3), 0, 0.02 * osc(t, 0.7, i * 0.2)))
        return p
    A.action('Idle', 2.0, idle, loop=True, step=2)


# ------------------------------------------------------------------ cart colossus
def cart(p, at, yaw, col='chrome', wheels=True, seat=True):
    """One welded shopping cart; origin at its floor centre, length along z, rim at y 1.2."""
    from inklib import M_at
    M = M_at(at, (0, yaw, 0))
    old = p.pre
    p.frame(M if old is None else old @ M)
    w, d, y0, y1 = 0.52, 0.78, 0.5, 1.2
    bx(p, -w, y0 - 0.05, -d, w, y0, d, 'midsteel', bev=0.01)
    for y in (y0, (y0 + y1) / 2, y1):
        r = 0.026 if y == y1 else 0.018
        beam(p, (-w, y, -d), (w, y, -d), r, r, 5, col)
        beam(p, (-w, y, d), (w, y, d), r, r, 5, col)
        beam(p, (-w, y, -d), (-w, y, d), r, r, 5, col)
        beam(p, (w, y, -d), (w, y, d), r, r, 5, col)
    for i in range(-3, 4):
        z = i * d * 0.28
        beam(p, (-w, y0, z), (-w, y1, z), 0.012, 0.012, 4, col, hull=False)
        beam(p, (w, y0, z), (w, y1, z), 0.012, 0.012, 4, col, hull=False)
    for i in range(-2, 3):
        x = i * w * 0.38
        beam(p, (x, y0, -d), (x, y1, -d), 0.012, 0.012, 4, col, hull=False)
        beam(p, (x, y0, d), (x, y1, d), 0.012, 0.012, 4, col, hull=False)
    # handle with a red plastic grip, child-seat flap, coin lock
    beam(p, (-w, y1, -d), (-w, y1 + 0.3, -d - 0.14), 0.022, 0.022, 5, col)
    beam(p, (w, y1, -d), (w, y1 + 0.3, -d - 0.14), 0.022, 0.022, 5, col)
    beam(p, (-w - 0.02, y1 + 0.3, -d - 0.14), (w + 0.02, y1 + 0.3, -d - 0.14), 0.04, 0.04, 8, 'red')
    if seat:
        bx(p, -w + 0.05, y1 - 0.2, -d + 0.02, w - 0.05, y1 - 0.02, -d + 0.06, 'red', hull=False)
    bx(p, w - 0.12, y1 + 0.24, -d - 0.16, w - 0.02, y1 + 0.32, -d - 0.08, 'amber', hull=False, wear=False)
    for (x, z) in ((-w + 0.06, -d + 0.12), (w - 0.06, -d + 0.12), (-w + 0.06, d - 0.12), (w - 0.06, d - 0.12)):
        beam(p, (x, 0.16, z), (x, y0 - 0.05, z), 0.02, 0.02, 5, 'midsteel')
        if wheels:
            xcyl(p, x - 0.03, x + 0.03, 0.09, z, 0.09, 8, 'rubber')
    p.frame(old)


def colossus(fam):
    A = fam.asset('BOSS_COLOSSUS', budget=20000)
    lower = [(0, 1.5, 0), (0, -1.5, PI), (-1.5, 0, PI / 2), (1.5, 0, -PI / 2)]
    upper = [(0.9, 0.9, PI / 4), (-0.9, 0.9, -PI / 4), (-0.9, -0.9, PI / 4), (0.9, -0.9, -PI / 4)]
    base = A.part('Base')
    bx(base, -1.9, 0, -1.9, 1.9, 0.08, 1.9, 'gunmetal', bev=0.03)
    hazard(base, -1.8, 1.8, 0.0, 0.08, 1.91, 12)
    for (x, z) in ((-1.6, -1.6), (1.6, -1.6), (-1.6, 1.6), (1.6, 1.6)):
        cyl(base, x, 0.0, z, 0.12, 0.12, 0.14, 8, 'gunmetal', bev=0.02)
        xcyl(base, x - 0.05, x + 0.05, 0.1, z + 0.08, 0.1, 8, 'rubber', hull=False)
    shell = A.part('Shell')
    for (x, z, yaw) in lower:
        cart(shell, (x, 0, z), yaw, wheels=False)
    for (x, z, yaw) in upper:
        cart(shell, (x, 1.2, z), yaw, wheels=False, seat=False)
    for (x, z, yaw) in upper:
        cart(shell, (x, 2.4, z), -yaw, wheels=False, seat=False)
    # checkout-lane skirt around the core and welds where carts meet
    for (x0, z0, x1, z1) in ((-0.72, 0.66, 0.72, 0.7), (-0.72, -0.7, 0.72, -0.66), (-0.72, -0.7, -0.68, 0.7),
                             (0.68, -0.7, 0.72, 0.7)):
        bx(shell, x0, 0.42, z0, x1, 1.15, z1, 'chrome', bev=0.01)
    bx(shell, -0.72, 1.12, -0.72, 0.72, 1.18, 0.72, 'chrome', bev=0.02)
    for (x, y, z) in ((-0.9, 1.2, 0.9), (0.9, 1.2, 0.9), (-0.9, 1.2, -0.9), (0.9, 1.2, -0.9),
                      (-0.9, 2.4, 0.9), (0.9, 2.4, 0.9), (-0.9, 2.4, -0.9), (0.9, 2.4, -0.9)):
        ell(shell, x, y + 0.02, z, 0.12, 0.1, 0.12, 8, 5, 'gunmetal', jitter=0.15, seed=int(abs(x * 10 + y * 3)))
    bx(shell, -1.55, 1.12, -0.12, -0.9, 1.2, 0.12, 'tangerine')
    bx(shell, 0.9, 1.12, -0.12, 1.55, 1.2, 0.12, 'tangerine')
    for (x, z) in ((-1.1, 1.62), (1.1, 1.62), (0.0, 1.75)):
        shell.box((x, 0.85, z), (0.36, 0.22, 0.02), 'paper', bev=0.0, hull=False, wear=False)
        shell.box((x, 0.85, z + 0.012), (0.3, 0.04, 0.01), 'red', bev=0.0, hull=False, wear=False)
    core = A.part('Core', 'core')
    bx(core, -0.6, 0.42, -0.85, 0.6, 0.66, 0.85, 'gunmetal', bev=0.03)
    bx(core, -0.56, 0.66, -0.8, 0.56, 0.72, 0.8, 'amber', bev=0.02)
    xcyl(core, -0.6, 0.6, 0.62, -0.85, 0.09, 10, 'chrome')
    xcyl(core, -0.6, 0.6, 0.62, 0.85, 0.09, 10, 'chrome')
    for k in range(5):
        s = -0.5 + k * 0.25
        bx(core, s, 0.72, -0.8, s + 0.05, 0.75, 0.8, 'tangerine', hull=False)
    bx(core, -0.3, 0.75, -0.15, 0.3, 0.95, 0.15, 'teal', bev=0.03)
    bx(core, -0.25, 0.95, -0.1, 0.25, 0.97, 0.1, 'sky', hull=False, wear=False)
    bx(core, 0.35, 0.72, 0.4, 0.6, 1.1, 0.75, 'paper', bev=0.03)
    for k in range(6):
        bx(core, 0.38 + (k % 3) * 0.07, 1.0 - (k // 3) * 0.08, 0.755, 0.43 + (k % 3) * 0.07,
           1.05 - (k // 3) * 0.08, 0.77, 'ink' if k != 4 else 'red', hull=False, wear=False)
    arms = []
    for s in (-1, 1):
        a = A.part('ArmL' if s < 0 else 'ArmR')
        beam(a, (0, 0, 0), (0.9 * s, 0.5, 0.3), 0.09, 0.08, 8, 'gunmetal')
        ell(a, 0.9 * s, 0.5, 0.3, 0.12, 0.12, 0.12, 8, 5, 'gunmetal')
        beam(a, (0.9 * s, 0.5, 0.3), (1.5 * s, -0.4, 0.5), 0.08, 0.07, 8, 'gunmetal')
        beam(a, (1.5 * s, -0.4, 0.1), (1.5 * s, -0.4, 0.9), 0.07, 0.07, 8, 'red')
        for zz in (0.12, 0.88):
            beam(a, (1.5 * s, -0.4, zz), (1.62 * s, -0.75, zz), 0.03, 0.03, 5, 'chrome')
        beam(a, (0.2 * s, 0.1, 0.06), (0.85 * s, 0.45, 0.3), 0.03, 0.03, 5, 'chrome', hull=False)
        arms.append(a)
    wheels = []
    for nm in ('WheelL', 'WheelR'):
        w = A.part(nm, 'leg')
        xcyl(w, -0.06, 0.06, 0, 0, 0.15, 12, 'rubber', bev=0.02)
        xcyl(w, -0.07, 0.07, 0, 0, 0.07, 8, 'chrome')
        w.box((0, 0.17, 0), (0.05, 0.18, 0.05), 'midsteel', bev=0.0, hull=False)
        wheels.append(w)
    bsk = A.part('Basket')
    # big wire basket of Bomber bottles (phase 2 drops them)
    for y, r in ((0.0, 0.6), (0.55, 0.75), (1.1, 0.9)):
        for (a0, a1) in (((-r, -r), (r, -r)), ((-r, r), (r, r)), ((-r, -r), (-r, r)), ((r, -r), (r, r))):
            beam(bsk, (a0[0], y, a0[1]), (a1[0], y, a1[1]), 0.03, 0.03, 5, 'chrome')
    for k in range(-2, 3):
        f = k / 2.0
        for (sx, sz) in ((1, 0), (0, 1)):
            for sg in (-1, 1):
                pa = (f * 0.6 if sz else sg * 0.6, 0.0, sg * 0.6 if sz else f * 0.6)
                pb = (f * 0.9 if sz else sg * 0.9, 1.1, sg * 0.9 if sz else f * 0.9)
                beam(bsk, pa, pb, 0.015, 0.015, 4, 'chrome', hull=False)
    bx(bsk, -0.6, -0.04, -0.6, 0.6, 0.02, 0.6, 'midsteel', bev=0.01)
    for (x, z, ang) in ((-0.3, -0.2, 0.2), (0.25, 0.15, -0.3), (0.0, 0.4, 0.1)):
        bsk.lathe((x, 0.0, z), [(0, 0.0), (0.16, 0.0), (0.18, 0.05), (0.18, 0.5), (0.1, 0.68), (0.06, 0.78),
                                (0.07, 0.86), (0, 0.86)], None, n=10,
                  cols=['bottle_dark', 'bottle', 'bottle', 'bottle', 'bottle', 'red', 'red'], rot=(ang, 0, ang * 0.5))
    beam(bsk, (-0.5, 1.2, 0.9), (0.5, 1.28, 0.95), 0.045, 0.045, 6, 'red')
    A.place(base)
    sh = A.place(shell)
    A.place(core)
    al = A.place(arms[0], (-1.15, 2.9, 0))
    ar = A.place(arms[1], (1.15, 2.9, 0))
    bk = A.place(bsk, (0, 3.6, 0))
    w0 = A.place(wheels[0], (-0.47, 0.14, 2.16))
    w1 = A.place(wheels[1], (0.47, 0.14, 2.16))
    A.socket('CORE', (0, 2.1, 0))

    def idle(t):
        return {al.name: ((0, 0, 0), (0, 0, 0.02 + 0.08 * osc(t, 2.0))),
                ar.name: ((0, 0, 0), (0, 0, -0.02 - 0.08 * osc(t, 2.0))),
                bk.name: ((0, 0, 0), (0, 0, 0.035 * osc(t, 2.0))),
                w0.name: ((0, 0, 0), (TAU * t, 0, 0)), w1.name: ((0, 0, 0), (TAU * t, 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=2)


# ------------------------------------------------------------------ compactor prime
def compactor(fam):
    A = fam.asset('BOSS_COMPACTOR', budget=20000)
    base = A.part('Base')
    bx(base, -1.6, 0.85, -1.35, 1.6, 1.1, 1.35, 'gunmetal', bev=0.05)
    for (x, z) in ((-1.45, -1.1), (1.45, -1.1), (-1.45, 1.1), (1.45, 1.1)):
        cyl(base, x, 0.15, z, 0.28, 0.26, 0.62, 12, 'gunmetal', bev=0.03)
        cyl(base, x, 0.0, z, 0.34, 0.34, 0.16, 12, 'rubber', bev=0.03)
        cyl(base, x, 0.4, z, 0.29, 0.29, 0.08, 12, 'amber', hull=False, wear=False)
        beam(base, (x * 0.8, 0.9, z * 0.75), (x, 0.6, z), 0.06, 0.05, 6, 'chrome')
    bx(base, -1.62, 0.9, 1.3, 1.62, 1.04, 1.36, 'amber')
    hazard(base, -1.5, 1.5, 0.88, 1.06, 1.37, 14)
    legs = []
    for nm in ('LegL', 'LegR'):
        lg = A.part(nm, 'leg')
        beam(lg, (0, 0, 0), (0, -0.55, 0.05), 0.2, 0.17, 12, 'gunmetal')
        beam(lg, (0, -0.5, 0.05), (0, -0.92, 0.0), 0.12, 0.1, 10, 'chrome')
        ell(lg, 0, -0.92, 0, 0.14, 0.14, 0.14, 10, 6, 'midsteel')
        bx(lg, -0.3, -1.04, -0.28, 0.3, -0.94, 0.44, 'gunmetal', bev=0.03)
        bx(lg, -0.28, -1.0, 0.44, 0.28, -0.95, 0.46, 'amber', hull=False, wear=False)
        for zz in (0.3, 0.0, -0.2):
            bx(lg, -0.31, -1.05, zz - 0.04, 0.31, -1.02, zz + 0.04, 'rubber', hull=False)
        beam(lg, (0.15, -0.05, 0.12), (0.12, -0.5, 0.15), 0.035, 0.035, 6, 'rubber', hull=False)
        legs.append(lg)
    shell = A.part('Shell')
    # compactor housing: steel box with ribs, teal trims, warning plates, control panel, vents
    bx(shell, -1.8, 1.2, 1.5, 1.8, 3.9, 1.7, 'steel', bev=0.06, seg=2)
    bx(shell, -1.8, 1.2, -1.7, 1.8, 3.9, -1.5, 'steel', bev=0.06, seg=2)
    bx(shell, -1.8, 1.2, -1.5, -1.5, 3.9, 1.5, 'steel', bev=0.04)
    bx(shell, 1.5, 1.2, -1.5, 1.8, 3.9, 1.5, 'steel', bev=0.04)
    bx(shell, -1.84, 3.85, -1.74, 1.84, 4.02, 1.74, 'gunmetal', bev=0.06)
    for x in (-1.2, -0.6, 0.0, 0.6, 1.2):
        bx(shell, x - 0.05, 1.25, 1.7, x + 0.05, 3.8, 1.75, 'steel_edge', bev=0.015, hull=False)
        bx(shell, x - 0.05, 1.25, -1.75, x + 0.05, 3.8, -1.7, 'steel_edge', bev=0.015, hull=False)
    bx(shell, -1.82, 2.0, 1.7, 1.82, 2.1, 1.76, 'teal', hull=False, wear=False)
    bx(shell, 1.8, 2.0, -1.5, 1.86, 2.1, 1.5, 'teal', hull=False, wear=False)
    bx(shell, -1.86, 2.0, -1.5, -1.8, 2.1, 1.5, 'teal', hull=False, wear=False)
    hazard(shell, -1.6, 1.6, 1.45, 1.65, 1.76, 12)
    bx(shell, 0.6, 2.4, 1.72, 1.4, 3.2, 1.82, 'gunmetal', bev=0.03)
    for k in range(6):
        cx = 0.75 + (k % 3) * 0.25
        cy = 3.0 - (k // 3) * 0.3
        shell.cyl((cx, cy, 1.83), 0.07, 0.04, ['red', 'amber', 'teal'][k % 3], n=10, axis='z', bev=0.01, hull=False)
    bx(shell, 0.7, 2.5, 1.82, 1.3, 2.62, 1.84, 'sky', hull=False, wear=False)
    for k in range(5):
        y = 2.5 + k * 0.22
        bx(shell, -1.86, y, -1.2, -1.81, y + 0.08, -0.3, 'ink', hull=False, wear=False)
        bx(shell, 1.81, y, 0.3, 1.86, y + 0.08, 1.2, 'ink', hull=False, wear=False)
    rivet_line(shell, (-1.6, 3.6, 1.76), (1.6, 3.6, 1.76), (0, 0, 1), 10)
    rivet_line(shell, (-1.6, 3.6, -1.76), (1.6, 3.6, -1.76), (0, 0, -1), 10)
    rivet_line(shell, (-1.6, 1.3, 1.76), (1.6, 1.3, 1.76), (0, 0, 1), 10)
    core = A.part('Core', 'core')
    bx(core, -1.2, 1.3, -1.2, 1.2, 2.6, 1.2, 'teal', bev=0.08, seg=2)
    bx(core, -1.26, 2.55, -1.26, 1.26, 2.62, 1.26, 'gunmetal', bev=0.01)
    for k in range(4):
        y = 1.5 + k * 0.28
        bx(core, -1.22, y, -1.22, 1.22, y + 0.06, 1.22, 'teal_hi', hull=False, wear=False)
    crush = A.part('Crusher')
    bx(crush, -1.75, 1.05, -1.65, 1.75, 1.22, 1.65, 'gunmetal', bev=0.04)
    bx(crush, -1.7, 1.02, -1.6, 1.7, 1.06, 1.6, 'amber')
    for k in range(8):
        tx = -1.55 + k * 0.42
        bx(crush, tx, 0.96, -1.5, tx + 0.14, 1.05, 1.5, 'midsteel', bev=0.01)
    hazard(crush, -1.7, 1.7, 1.08, 1.2, 1.66, 14)
    mag = A.part('Magnet')
    # lattice crane arm: two chords with cross braces to a heavy magnet head
    for dz in (-0.12, 0.12):
        beam(mag, (0, 0, dz), (0.9, 0.6, dz), 0.07, 0.07, 6, 'tangerine')
        beam(mag, (0.9, 0.6, dz), (1.9, -0.85, dz), 0.065, 0.065, 6, 'tangerine')
    for k in range(5):
        f = (k + 0.5) / 5
        a = (0.9 * f, 0.6 * f, -0.12)
        b = (0.9 * f, 0.6 * f, 0.12)
        beam(mag, a, b, 0.03, 0.03, 5, 'gunmetal', hull=False)
        c = (0.9 + 1.0 * f, 0.6 - 1.45 * f, -0.12)
        d = (0.9 + 1.0 * f, 0.6 - 1.45 * f, 0.12)
        beam(mag, c, d, 0.03, 0.03, 5, 'gunmetal', hull=False)
    ell(mag, 0.9, 0.6, 0, 0.16, 0.16, 0.2, 10, 6, 'gunmetal')
    ell(mag, 0, 0, 0, 0.2, 0.2, 0.22, 10, 6, 'gunmetal')
    beam(mag, (1.9, -0.85, 0), (1.9, -0.95, 0), 0.08, 0.08, 8, 'gunmetal')
    cyl(mag, 1.9, -1.3, 0, 0.44, 0.42, 0.36, 18, 'gunmetal', bev=0.04)
    cyl(mag, 1.9, -1.36, 0, 0.46, 0.46, 0.07, 18, 'midsteel', bev=0.01)
    cyl(mag, 1.9, -1.37, 0, 0.3, 0.3, 0.02, 14, 'red', hull=False, wear=False)
    beam(mag, (0.2, -0.05, 0.15), (1.7, -1.0, 0.2), 0.03, 0.03, 5, 'rubber', hull=False)
    coil = A.part('Coil')
    tor(coil, 0, 0, 0, 0.47, 0.075, 20, 6, 'teal', plane='y')
    for k in range(8):
        a = k * TAU / 8
        coil.box((0.47 * math.cos(a), 0, -0.47 * math.sin(a)), (0.05, 0.17, 0.05), 'gunmetal', bev=0.0, hull=False,
                 rot=(0, a, 0))
    ant = A.part('Antenna')
    beam(ant, (0, 0, 0), (0, 1.1, 0), 0.04, 0.03, 8, 'gunmetal')
    bx(ant, -0.08, 0.3, -0.08, 0.08, 0.36, 0.08, 'tin', bev=0.0)
    bx(ant, -0.05, 0.6, -0.05, 0.14, 0.68, 0.05, 'steel', bev=0.0)
    bx(ant, -0.12, 0.84, -0.04, 0.03, 0.9, 0.04, 'tin', bev=0.0)
    ant.lathe((0.08, 0.45, 0.0), [(0, 0), (0.05, 0), (0.055, 0.02), (0.055, 0.1), (0.05, 0.12), (0, 0.12)], None,
              n=8, cols=['can', 'can', 'can', 'tin', 'tin'], rot=(0, 0, 0.6))
    ell(ant, 0, 1.12, 0, 0.06, 0.06, 0.06, 8, 5, 'amber')
    A.place(base)
    ll = A.place(legs[0], (-1.2, 1.04, 0))
    lr = A.place(legs[1], (1.2, 1.04, 0))
    A.place(shell)
    A.place(core)
    A.place(crush)
    mg = A.place(mag, (1.5, 3.9, 0))
    A.place(coil, (3.4, 2.9, 0))
    an = A.place(ant, (-1.2, 4.0, -0.8))
    A.socket('CORE', (0, 1.7, 0))

    def idle(t):
        return {ll.name: ((0, 0, 0), (0.14 * osc(t, 2.0), 0, 0)), lr.name: ((0, 0, 0), (0.14 * osc(t, 2.0, 0.5), 0, 0)),
                mg.name: ((0, 0, 0), (0, 0, 0.06 * osc(t, 2.0))), an.name: ((0, 0, 0), (0, 0, 0.07 * osc(t, 1.0)))}
    A.action('Idle', 2.0, idle, loop=True, step=2)


BOSSES = [skimmer, tank, colossus, compactor]


def build(only=None):
    fam = Family('bosses', 'fps-bosses.glb', hull=0.025, bev=0.03, ao_dist=0.5)
    fam.frame_step = 3
    for fn in BOSSES:
        if only and fn.__name__ not in only:
            continue
        fn(fam)
    return fam
