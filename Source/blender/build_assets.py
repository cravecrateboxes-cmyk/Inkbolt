#!/usr/bin/env python3
"""
INKBOLT procedural asset build (brief section 3).

    pip install bpy                       # Blender as a Python module (3.11)
    python build_assets.py                # every family
    python build_assets.py --family bots  # one family: bots | weapons | bosses
    python build_assets.py --family bots --only crawler,gunner   # iterate on a few

Writes Source/assets/fps-<family>.glb (KHR_mesh_quantization) and the
family palette PNG in Source/assets/palettes/. Prints the triangle report
against the brief 3.2 budgets (counts include the baked ink hull).

The family modules (fam_*.py) hold one function per model; inklib.py holds
the palette, bevelled primitives, hull bake, AO bake, actions and export.
"""
import argparse
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import inklib  # noqa: E402
import quantize_glb  # noqa: E402

OUT = os.path.join(os.path.dirname(HERE), 'assets')


def family_module(name):
    if name == 'bots':
        import fam_bots as m
    elif name == 'weapons':
        import fam_weapons as m
    elif name == 'bosses':
        import fam_bosses as m
    else:
        raise SystemExit('unknown family ' + name)
    return m


def run(name, only=None, keep_raw=False):
    mod = family_module(name)
    fam = mod.build(only)
    report = []
    raw = inklib.export_family(fam, OUT, report)
    out = os.path.join(OUT, fam.glb_name)
    size = quantize_glb.main(raw, out)
    raw_size = os.path.getsize(raw)
    if not keep_raw:
        os.remove(raw)
    # optional EXT_meshopt_compression: adopted only when it saves >= 30% (brief 3.4)
    node = shutil.which('node')
    tool = os.path.join(os.path.dirname(HERE), 'tools', 'meshopt_glb.js')
    if node and os.path.exists(tool):
        tmp = out + '.meshopt'
        r = subprocess.run([node, tool, out, tmp], capture_output=True, text=True)
        if r.returncode == 0 and os.path.exists(tmp) and os.path.getsize(tmp) <= size * 0.7:
            print(r.stdout.strip())
            os.replace(tmp, out)
            size = os.path.getsize(out)
        else:
            print('meshopt skipped: ' + (r.stdout + r.stderr).strip())
            if os.path.exists(tmp):
                os.remove(tmp)
    print('\n== %s: %s  %.1f KB (raw %.1f KB), palette %d cells' % (
        name, fam.glb_name, size / 1024.0, raw_size / 1024.0, len(fam.pal.names)))
    bad = 0
    for (asset, tris, budget, parts) in report:
        flag = ''
        if budget and tris > budget:
            flag = '  OVER BUDGET'
            bad += 1
        print('  %-28s %6d tris%s' % (asset, tris, (' / %d' % budget if budget else '') + flag))
        print('      ' + parts)
    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--family', default='all')
    ap.add_argument('--only', default='')
    ap.add_argument('--keep-raw', action='store_true')
    a = ap.parse_args()
    fams = ['bots', 'weapons', 'bosses'] if a.family == 'all' else [a.family]
    only = [s for s in a.only.split(',') if s] or None
    bad = 0
    for f in fams:
        bad += run(f, only, a.keep_raw)
    if bad:
        print('\n%d asset(s) over budget' % bad)


if __name__ == '__main__':
    main()
