#!/usr/bin/env python3
"""
KHR_mesh_quantization pass for INKBOLT GLBs (pure Python, no dependencies).

  python quantize_glb.py in.glb out.glb

* POSITION   -> SHORT normalized, per-mesh uniform box. The dequantisation
                (scale + offset) goes on a child node "<node>_q" that carries the
                mesh, so the part node keeps its pivot transform and animation.
* NORMAL     -> BYTE normalized (stride 4)
* TEXCOORD_0 -> UNSIGNED_SHORT normalized
* COLOR_0    -> UNSIGNED_BYTE normalized RGBA
* indices    -> UNSIGNED_SHORT when they fit
* animation rotations -> SHORT normalized; times/translations stay float
Supported by the three.js r128 GLTFLoader.
"""
import json
import math
import struct
import sys

COMP = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    d = open(path, 'rb').read()
    magic, ver, length = struct.unpack_from('<III', d, 0)
    assert magic == 0x46546C67
    off = 12
    js, bin_ = None, b''
    while off < length:
        clen, ctype = struct.unpack_from('<II', d, off)
        chunk = d[off + 8:off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk.decode('utf8'))
        elif ctype == 0x004E4942:
            bin_ = chunk
        off += 8 + clen
    return js, bin_


def read_accessor(js, bin_, ai):
    a = js['accessors'][ai]
    bv = js['bufferViews'][a['bufferView']]
    fmt, size = COMP[a['componentType']]
    n = NCOMP[a['type']]
    stride = bv.get('byteStride', size * n)
    base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = []
    norm = a.get('normalized', False)
    for i in range(a['count']):
        vals = struct.unpack_from('<' + fmt * n, bin_, base + i * stride)
        if norm:
            if fmt == 'B':
                vals = tuple(v / 255.0 for v in vals)
            elif fmt == 'H':
                vals = tuple(v / 65535.0 for v in vals)
            elif fmt == 'b':
                vals = tuple(max(v / 127.0, -1.0) for v in vals)
            elif fmt == 'h':
                vals = tuple(max(v / 32767.0, -1.0) for v in vals)
        out.append(vals)
    return out


class Writer:
    def __init__(self):
        self.buf = bytearray()
        self.views = []
        self.accessors = []

    def _align(self, n=4):
        while len(self.buf) % n:
            self.buf.append(0)

    def add(self, rows, ctype, typ, normalized=False, target=None, minmax=False, stride=None):
        fmt, size = COMP[ctype]
        n = NCOMP[typ]
        el = size * n
        st = stride or el
        self._align(4)
        start = len(self.buf)
        for r in rows:
            self.buf += struct.pack('<' + fmt * n, *r)
            pad = st - el
            if pad:
                self.buf += b'\0' * pad
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(self.buf) - start}
        if stride and stride != el:
            view['byteStride'] = stride
        elif target == 34962 and el % 4:
            view['byteStride'] = el + (4 - el % 4)
        if target:
            view['target'] = target
        self.views.append(view)
        acc = {'bufferView': len(self.views) - 1, 'componentType': ctype, 'count': len(rows), 'type': typ}
        if normalized:
            acc['normalized'] = True
        if minmax and rows:
            acc['min'] = [min(r[i] for r in rows) for i in range(n)]
            acc['max'] = [max(r[i] for r in rows) for i in range(n)]
        self.accessors.append(acc)
        return len(self.accessors) - 1

    def add_raw(self, data, target=None):
        self._align(4)
        start = len(self.buf)
        self.buf += data
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(data)}
        if target:
            view['target'] = target
        self.views.append(view)
        return len(self.views) - 1


def q16(v):
    return max(-32767, min(32767, int(round(v * 32767))))


def quantize(js, bin_):
    W = Writer()
    remap = {}
    mesh_q = {}
    for mi, mesh in enumerate(js.get('meshes', [])):
        # uniform box over all primitives of the mesh
        lo = [1e9] * 3
        hi = [-1e9] * 3
        for prim in mesh['primitives']:
            for p in read_accessor(js, bin_, prim['attributes']['POSITION']):
                for k in range(3):
                    lo[k] = min(lo[k], p[k])
                    hi[k] = max(hi[k], p[k])
        ctr = [(lo[k] + hi[k]) / 2 for k in range(3)]
        half = max(max((hi[k] - lo[k]) / 2 for k in range(3)), 1e-6)
        mesh_q[mi] = (ctr, half)
        for prim in mesh['primitives']:
            at = prim['attributes']
            new = {}
            pos = read_accessor(js, bin_, at['POSITION'])
            qp = [tuple(q16((p[k] - ctr[k]) / half) for k in range(3)) for p in pos]
            new['POSITION'] = W.add([r + (0,) for r in qp], 5122, 'VEC4', True, 34962, minmax=False)
            # glTF wants VEC3 for POSITION: rewrite the accessor as VEC3 over a stride-8 view
            acc = W.accessors[new['POSITION']]
            acc['type'] = 'VEC3'
            W.views[acc['bufferView']]['byteStride'] = 8
            acc['min'] = [min(r[i] for r in qp) for i in range(3)]
            acc['max'] = [max(r[i] for r in qp) for i in range(3)]
            if 'NORMAL' in at:
                nr = read_accessor(js, bin_, at['NORMAL'])
                rows = []
                for n in nr:
                    l = math.sqrt(sum(c * c for c in n)) or 1.0
                    rows.append(tuple(max(-127, min(127, int(round(c / l * 127)))) for c in n) + (0,))
                ai = W.add(rows, 5120, 'VEC4', True, 34962)
                W.accessors[ai]['type'] = 'VEC3'
                W.views[W.accessors[ai]['bufferView']]['byteStride'] = 4
                new['NORMAL'] = ai
            if 'TEXCOORD_0' in at:
                uv = read_accessor(js, bin_, at['TEXCOORD_0'])
                rows = [tuple(max(0, min(65535, int(round(c * 65535)))) for c in t) for t in uv]
                new['TEXCOORD_0'] = W.add(rows, 5123, 'VEC2', True, 34962)
            if 'COLOR_0' in at:
                cl = read_accessor(js, bin_, at['COLOR_0'])
                rows = []
                for c in cl:
                    c = tuple(c) + ((1.0,) if len(c) == 3 else ())
                    rows.append(tuple(max(0, min(255, int(round(v * 255)))) for v in c))
                new['COLOR_0'] = W.add(rows, 5121, 'VEC4', True, 34962)
            for k, v in at.items():
                if k not in new and not k.startswith('TANGENT'):
                    rows = read_accessor(js, bin_, v)
                    a = js['accessors'][v]
                    new[k] = W.add(rows, a['componentType'], a['type'], a.get('normalized', False), 34962)
            prim['attributes'] = new
            if 'indices' in prim:
                idx = read_accessor(js, bin_, prim['indices'])
                mx = max(i[0] for i in idx) if idx else 0
                ct = 5123 if mx < 65535 else 5125
                prim['indices'] = W.add(idx, ct, 'SCALAR', False, 34963)
    # animations
    for anim in js.get('animations', []):
        paths = {ch['sampler']: ch['target']['path'] for ch in anim['channels']}
        for si, smp in enumerate(anim['samplers']):
            inp = read_accessor(js, bin_, smp['input'])
            out_acc = js['accessors'][smp['output']]
            outp = read_accessor(js, bin_, smp['output'])
            key = ('in', smp['input'])
            if key not in remap:
                remap[key] = W.add(inp, 5126, 'SCALAR', False, None, minmax=True)
            smp['input'] = remap[key]
            path = paths.get(si)
            if path == 'rotation':
                rows = [tuple(q16(c) for c in q) for q in outp]
                smp['output'] = W.add(rows, 5122, 'VEC4', True)
            else:
                smp['output'] = W.add(outp, 5126, out_acc['type'])
    # images
    for img in js.get('images', []):
        if 'bufferView' in img:
            bv = js['bufferViews'][img['bufferView']]
            data = bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
            img['bufferView'] = W.add_raw(data)
    # move each mesh onto a dequantising child node
    nodes = js['nodes']
    for ni in range(len(nodes)):
        nd = nodes[ni]
        if 'mesh' not in nd:
            continue
        ctr, half = mesh_q[nd['mesh']]
        child = {'name': nd.get('name', 'n') + '_q', 'mesh': nd.pop('mesh'),
                 'translation': ctr, 'scale': [half, half, half]}
        nodes.append(child)
        nd.setdefault('children', []).append(len(nodes) - 1)
    js['accessors'] = W.accessors
    js['bufferViews'] = W.views
    js['buffers'] = [{'byteLength': len(W.buf)}]
    for k in ('extensionsUsed', 'extensionsRequired'):
        lst = js.setdefault(k, [])
        if 'KHR_mesh_quantization' not in lst:
            lst.append('KHR_mesh_quantization')
    return js, bytes(W.buf)


def write_glb(path, js, bin_):
    j = json.dumps(js, separators=(',', ':')).encode('utf8')
    while len(j) % 4:
        j += b' '
    b = bytearray(bin_)
    while len(b) % 4:
        b.append(0)
    total = 12 + 8 + len(j) + 8 + len(b)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(j), 0x4E4F534A))
        f.write(j)
        f.write(struct.pack('<II', len(b), 0x004E4942))
        f.write(b)
    return total


def main(src, dst):
    js, b = read_glb(src)
    js, b = quantize(js, b)
    return write_glb(dst, js, b)


if __name__ == '__main__':
    n = main(sys.argv[1], sys.argv[2])
    print('wrote %s (%d bytes)' % (sys.argv[2], n))
