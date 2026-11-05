"""
fps-weapons.glb: the 15 viewmodel weapons, throwables, projectiles and the
first-person work gloves (brief 3.2).

Conventions (match src/game/weapons.js framing): metres, origin at the right
hand (pistol-grip centre), barrel along +Z, +Y up. Upper receivers and slides
are light machined steel, frames Gunmetal, grips rubber, one Amber accent
stripe per weapon plus a small Pop Teal tell. Viewmodel hull 0.6 cm.

Per weapon: root WPN_<ID>; parts WPN_<ID>_Body plus moving parts (_Slide,
_Bolt, _Mag, _Trigger, _Hammer, _Cylinder, _Barrels, _Pump, _Hatch, _Lid);
sockets WPN_<ID>_MUZZLE / _EJECT / _MAG / _SCOPE / _HAND_L / _HAND_R.
Actions <ID>_Idle (2 s loop), _Draw (0.3 s), _Fire (one cycle) and _Reload
(length = the weapon's reload time; the game rescales it for Quick Hands).
Gloves: ARMS_GloveR (pistol-grip pose), ARMS_GloveL (support hand),
ARMS_FistR (melee handle), each with HAND sockets.
"""
import math
from inklib import Family, prim_cyl, prim_box, M_at
from mathutils import Matrix, Vector

PI = math.pi
TAU = 2 * PI

# reload times (s) from src/data/weapons.js
RELOAD = {'pip': 1.1, 'handcannon': 2.2, 'twintap': 1.3, 'buzz': 1.6, 'whisk': 1.4, 'hornet': 1.8,
          'rivet': 2.0, 'triplet': 2.2, 'longtom': 2.4, 'brick': 3.4, 'needle': 3.0, 'cancannon': 2.6,
          'scrapper': 0.5}


def S(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def win(t, a, b):
    if b <= a:
        return 1.0 if t >= b else 0.0
    return S((t - a) / (b - a))


def bump(t, a, m, b):
    if t <= a or t >= b:
        return 0.0
    if t < m:
        return S((t - a) / (m - a))
    return 1.0 - S((t - m) / (b - m))


def snap(t, a, m, b):
    """Fast out (linear-ish), eased return: a recoil cycle."""
    if t <= a or t >= b:
        return 0.0
    if t < m:
        x = (t - a) / (m - a)
        return 1 - (1 - x) * (1 - x)
    return 1.0 - S((t - m) / (b - m))


def V(*a):
    return a


# ------------------------------------------------------------------ helpers
def side(p, poly, thick, col, x=0.0, bev=0.004, seg=1, hull=True, side_col=None, wear=True, rot=(0, 0, 0)):
    """Prism from a (z, y) side profile, extruded across x."""
    p.prism((x, 0, 0), poly, thick, col, axis='x', bev=bev, seg=seg, hull=hull, side=side_col, wear=wear,
            rot=rot)


def zcyl(p, z0, z1, r, col, y=0.0, x=0.0, n=10, r2=None, bev=0.003, hull=True, caps=True, wear=True, cap=None):
    h = abs(z1 - z0)
    p.cyl((x, y, (z0 + z1) / 2), r, h, col, n=n, r2=r2, axis='z', bev=bev, hull=hull, caps=caps, wear=wear,
          cap=cap)


def bore(p, z, r, y=0.0, x=0.0):
    """Ink muzzle bore face (no hull)."""
    p.cyl((x, y, z), r, 0.004, 'ink', n=8, axis='z', bev=0.0, hull=False, wear=False)


def serrations(p, z0, z1, y0, y1, x, n=4, col='ink'):
    for i in range(n):
        z = z0 + (z1 - z0) * (i + 0.5) / n
        p.box((x, (y0 + y1) / 2, z), (0.003, y1 - y0, 0.004), col, bev=0.0, hull=False, wear=False, sym=True)


def stripe(p, z0, z1, y, x, h=0.008, col='amber'):
    p.box((x, y, (z0 + z1) / 2), (0.003, h, z1 - z0), col, bev=0.0, hull=False, wear=False, sym=True)


def mag_swap(t, T, drop=(0.0, -0.22, 0.02), out=(0.12, 0.32), inn=(0.52, 0.74), tilt=0.35):
    """Box-magazine reload as (dloc, drot) at absolute time t of a T-second clip."""
    u = t / T
    if u < out[0]:
        k = 0.0
    elif u < out[1]:
        k = S((u - out[0]) / (out[1] - out[0]))
    elif u < inn[0]:
        k = 1.0
    elif u < inn[1]:
        k = 1.0 - S((u - inn[0]) / (inn[1] - inn[0]))
    else:
        k = 0.0
    seat = -0.006 * bump(u, inn[1] - 0.04, inn[1], inn[1] + 0.06)
    return ((drop[0] * k, drop[1] * k + seat, drop[2] * k), (tilt * k, 0, 0.15 * k))


# ------------------------------------------------------------------ pistols
def pip(fam):
    A = fam.asset('WPN_PIP', budget=1500)
    body = A.part('Body')
    # frame + dust cover, trigger guard, raked rubber grip with stippling bands, beavertail
    side(body, [(-0.07, 0.04), (0.17, 0.04), (0.17, 0.012), (0.075, 0.006), (0.06, -0.01), (-0.025, -0.006),
                (-0.07, 0.008)], 0.036, 'gunmetal', bev=0.005)
    side(body, [(-0.052, 0.012), (0.005, 0.012), (-0.012, -0.112), (-0.072, -0.118), (-0.08, -0.06)], 0.042,
         'rubber', bev=0.006, seg=1)
    for i in range(3):
        y = -0.03 - i * 0.026
        body.box((0.0, y, -0.035 - (y + 0.03) * 0.15), (0.044, 0.008, 0.05), 'gunmetal', bev=0.0, hull=False,
                 rot=(0.15, 0, 0))
    side(body, [(-0.075, 0.04), (-0.09, 0.03), (-0.085, 0.012), (-0.07, 0.016)], 0.03, 'gunmetal', bev=0.003)
    body.box((0, -0.034, 0.045), (0.012, 0.008, 0.07), 'gunmetal', bev=0.0)
    body.box((0, -0.018, 0.077), (0.012, 0.04, 0.008), 'gunmetal', bev=0.0)
    body.box((0.019, 0.025, 0.12), (0.003, 0.01, 0.06), 'teal', bev=0.0, hull=False, wear=False)
    zcyl(body, 0.16, 0.2, 0.012, 'midsteel', y=0.075, n=8, bev=0.0, hull=False)
    slide = A.part('Slide', 'slide')
    side(slide, [(-0.075, 0.042), (0.19, 0.042), (0.19, 0.098), (0.176, 0.112), (-0.06, 0.112), (-0.075, 0.1)],
         0.042, 'chrome', bev=0.005, seg=2)
    serrations(slide, -0.062, -0.025, 0.055, 0.1, 0.0215, n=4)
    stripe(slide, 0.0, 0.17, 0.062, 0.0215)
    slide.box((0.012, 0.106, 0.045), (0.016, 0.012, 0.05), 'ink', bev=0.0, hull=False, wear=False)
    slide.box((0, 0.12, 0.17), (0.008, 0.014, 0.012), 'gunmetal', bev=0.0)
    slide.box((0, 0.118, -0.05), (0.03, 0.012, 0.012), 'gunmetal', bev=0.0)
    slide.box((0, 0.121, -0.05), (0.008, 0.008, 0.014), 'ink', bev=0.0, hull=False, wear=False)
    bore(slide, 0.191, 0.011, y=0.075)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.03, 0.0), (0.012, 0.0), (0.0, 0.1), (-0.042, 0.1)], 0.03, 'gunmetal', bev=0.0, hull=False)
    side(mag, [(-0.038, -0.012), (0.018, -0.012), (0.014, 0.004), (-0.044, 0.004)], 0.046, 'amber', bev=0.003)
    trig = A.part('Trigger', 'trigger')
    side(trig, [(0.0, 0.0), (0.008, 0.0), (0.004, -0.028), (-0.006, -0.03)], 0.01, 'amber', bev=0.0)
    A.place(body)
    sl = A.place(slide)
    mg = A.place(mag, (0.0, -0.118, -0.035), (0.13, 0, 0))
    tg = A.place(trig, (0.0, -0.004, 0.04))
    A.socket('MUZZLE', (0, 0.075, 0.2))
    A.socket('EJECT', (0.024, 0.1, 0.05))
    A.socket('MAG', (0, -0.118, -0.035))
    A.socket('HAND_L', (0, -0.04, 0.02))
    A.socket('HAND_R', (0, 0, 0))
    pistol_actions(A, sl, mg, tg, RELOAD['pip'], 0.034)


def pistol_actions(A, sl, mg, tg, T, travel, fire_len=0.16, extra=None):
    def idle(t):
        return {sl.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        k = snap(t, 0.0, 0.03, fire_len * 0.85)
        p = {sl.name: ((0, 0, -travel * k), (0, 0, 0))}
        if tg:
            p[tg.name] = ((0, 0, 0), (0.35 * bump(t, 0.0, 0.02, fire_len * 0.7), 0, 0))
        if extra:
            p.update(extra('fire', t))
        return p

    def reload(t):
        u = t / T
        lock = win(u, 0.02, 0.08) * (1 - win(u, 0.82, 0.86))
        rack = bump(u, 0.86, 0.9, 0.97)
        p = {sl.name: ((0, 0, -travel * max(lock, rack)), (0, 0, 0)), mg.name: mag_swap(t, T)}
        if extra:
            p.update(extra('reload', t))
        return p

    def draw(t):
        k = bump(t, 0.06, 0.15, 0.26)
        return {sl.name: ((0, 0, -travel * k), (0, 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', fire_len, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def handcannon(fam):
    A = fam.asset('WPN_HANDCANNON', budget=1500)
    body = A.part('Body')
    # heavy frame with a top strap, vent-ribbed barrel and full underlug, round-butt grip
    side(body, [(-0.06, 0.03), (0.08, 0.03), (0.08, 0.1), (0.06, 0.112), (-0.03, 0.112), (-0.06, 0.09)], 0.04,
         'gunmetal', bev=0.005, seg=1)
    side(body, [(0.06, 0.04), (0.29, 0.04), (0.29, 0.1), (0.06, 0.1)], 0.034, 'chrome', bev=0.005, seg=2)
    body.box((0, 0.106, 0.18), (0.014, 0.012, 0.23), 'gunmetal', bev=0.0)
    for i in range(5):
        body.box((0, 0.104, 0.09 + i * 0.045), (0.016, 0.008, 0.012), 'ink', bev=0.0, hull=False, wear=False)
    side(body, [(-0.05, 0.03), (0.0, 0.03), (-0.01, -0.1), (-0.06, -0.112), (-0.085, -0.07), (-0.075, -0.0)], 0.044,
         'wood', bev=0.007, seg=1)
    body.box((0, -0.05, -0.035), (0.046, 0.04, 0.012), 'gunmetal', bev=0.0, hull=False, rot=(0.3, 0, 0))
    body.box((0, -0.028, 0.035), (0.012, 0.008, 0.06), 'gunmetal', bev=0.0)
    body.box((0, -0.008, 0.064), (0.012, 0.04, 0.008), 'gunmetal', bev=0.0)
    stripe(body, 0.08, 0.27, 0.05, 0.0175)
    body.box((0, 0.122, 0.27), (0.01, 0.018, 0.016), 'teal', bev=0.0, wear=False)
    bore(body, 0.291, 0.014, y=0.07)
    body.bolt((0.021, 0.06, 0.0), (1, 0, 0), 0.007)
    cyl = A.part('Cylinder', 'cylinder')
    # six-shot drum with ink flutes, pivoting on its crane below-left
    zcyl(cyl, -0.032, 0.032, 0.046, 'chrome', y=0.035, x=0.022, n=12, bev=0.004)
    for i in range(6):
        a = i * TAU / 6 + PI / 6
        cyl.box((0.022 + math.cos(a) * 0.046, 0.035 + math.sin(a) * 0.046, 0), (0.006, 0.006, 0.052), 'ink',
                bev=0.0, hull=False, wear=False, rot=(0, 0, a))
    zcyl(cyl, -0.03, 0.08, 0.008, 'midsteel', y=0.0, x=0.0, n=6, bev=0.0, hull=False)
    mag = A.part('Mag', 'mag')
    for i in range(6):
        a = i * TAU / 6
        mag.cyl((0.022 + math.cos(a) * 0.028, 0.035 + math.sin(a) * 0.028, -0.034), 0.009, 0.01, 'gold', n=6,
                axis='z', bev=0.0, hull=False, wear=False)
    mag.cyl((0.022, 0.035, -0.045), 0.03, 0.014, 'gunmetal', n=8, axis='z', bev=0.003, hull=False)
    ham = A.part('Hammer', 'hammer')
    side(ham, [(0.0, 0.0), (0.0, 0.03), (-0.03, 0.042), (-0.034, 0.034), (-0.012, 0.0)], 0.012, 'gunmetal', bev=0.0)
    trig = A.part('Trigger', 'trigger')
    side(trig, [(0.0, 0.0), (0.008, 0.0), (0.004, -0.03), (-0.006, -0.032)], 0.01, 'amber', bev=0.0)
    A.place(body)
    cy = A.place(cyl, (-0.022, 0.035, 0.115))
    mg = A.place(mag, (-0.022, 0.035, 0.115))
    hm = A.place(ham, (0.0, 0.085, -0.045))
    tg = A.place(trig, (0.0, 0.0, 0.03))
    A.socket('MUZZLE', (0, 0.07, 0.29))
    A.socket('EJECT', (-0.03, 0.07, 0.05))
    A.socket('MAG', (0, 0.07, 0.08))
    A.socket('HAND_L', (0, -0.06, -0.02))
    A.socket('HAND_R', (0, 0, 0))
    T = RELOAD['handcannon']

    def idle(t):
        return {cy.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        cock = bump(t, 0.0, 0.03, 0.2)
        return {hm.name: ((0, 0, 0), (0.45 - 0.45 * win(t, 0.0, 0.02) + 0.45 * win(t, 0.12, 0.3), 0, 0)),
                cy.name: ((0, 0, 0), (0, 0, -TAU / 6 * win(t, 0.08, 0.22))),
                tg.name: ((0, 0, 0), (0.35 * cock, 0, 0))}

    def reload(t):
        u = t / T
        swing = win(u, 0.05, 0.17) * (1 - win(u, 0.84, 0.94))
        ej = win(u, 0.2, 0.3)
        back = 1 - win(u, 0.52, 0.7)
        load = win(u, 0.45, 0.68)
        sw = (-0.05 * swing, -0.012 * swing, 0)
        mg_dl = (sw[0] - 0.0 * ej, sw[1] - 0.25 * ej * back, sw[2] - 0.08 * ej * back - 0.06 * (1 - load) * (1 - back))
        return {cy.name: (sw, (0, 0, 1.1 * swing)),
                mg.name: (mg_dl, (0.8 * ej * back, 0, 1.1 * swing)),
                hm.name: ((0, 0, 0), (0, 0, 0))}

    def draw(t):
        return {cy.name: ((0, 0, 0), (0, 0, -TAU / 6 * win(t, 0.08, 0.24)))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', 0.32, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def twintap(fam):
    A = fam.asset('WPN_TWINTAP', budget=1500)
    body = A.part('Body')
    side(body, [(-0.1, 0.035), (0.1, 0.035), (0.1, 0.005), (0.03, 0.0), (0.02, -0.012), (-0.06, -0.008),
                (-0.1, 0.006)], 0.05, 'gunmetal', bev=0.005)
    side(body, [(-0.075, 0.008), (-0.02, 0.008), (-0.038, -0.11), (-0.095, -0.116), (-0.102, -0.058)], 0.046,
         'rubber', bev=0.006)
    for i in range(3):
        body.box((0.0, -0.032 - i * 0.026, -0.06 - i * 0.004), (0.048, 0.008, 0.05), 'gunmetal', bev=0.0,
                 hull=False, rot=(0.15, 0, 0))
    body.box((0, -0.03, 0.01), (0.012, 0.008, 0.07), 'gunmetal', bev=0.0)
    body.box((0, -0.014, 0.043), (0.012, 0.04, 0.008), 'gunmetal', bev=0.0)
    zcyl(body, 0.1, 0.33, 0.017, 'midsteel', y=0.068, x=-0.019, n=8, bev=0.002)
    zcyl(body, 0.1, 0.33, 0.017, 'midsteel', y=0.068, x=0.019, n=8, bev=0.002)
    body.box((0, 0.068, 0.31), (0.08, 0.044, 0.03), 'chrome', bev=0.004)
    body.box((0, 0.068, 0.2), (0.07, 0.03, 0.02), 'gunmetal', bev=0.0, hull=False)
    bore(body, 0.326, 0.011, y=0.068, x=-0.019)
    bore(body, 0.326, 0.011, y=0.068, x=0.019)
    body.box((0.0, 0.095, 0.31), (0.012, 0.01, 0.016), 'teal', bev=0.0, wear=False)
    slide = A.part('Slide', 'slide')
    side(slide, [(-0.105, 0.035), (0.11, 0.035), (0.11, 0.1), (0.09, 0.115), (-0.09, 0.115), (-0.105, 0.1)], 0.062,
         'chrome', bev=0.005, seg=2)
    serrations(slide, -0.095, -0.055, 0.05, 0.105, 0.0315, n=4)
    stripe(slide, -0.04, 0.1, 0.06, 0.0315)
    slide.box((0, 0.121, -0.08), (0.04, 0.012, 0.012), 'gunmetal', bev=0.0)
    slide.box((0.016, 0.109, 0.0), (0.02, 0.012, 0.05), 'ink', bev=0.0, hull=False, wear=False)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.045, 0.0), (0.0, 0.0), (-0.012, 0.1), (-0.06, 0.1)], 0.034, 'gunmetal', bev=0.0, hull=False)
    side(mag, [(-0.055, -0.012), (0.008, -0.012), (0.004, 0.004), (-0.06, 0.004)], 0.05, 'amber', bev=0.003)
    trig = A.part('Trigger', 'trigger')
    side(trig, [(0.0, 0.0), (0.008, 0.0), (0.004, -0.028), (-0.006, -0.03)], 0.01, 'amber', bev=0.0)
    A.place(body)
    sl = A.place(slide)
    mg = A.place(mag, (0.0, -0.116, -0.05), (0.13, 0, 0))
    tg = A.place(trig, (0.0, -0.002, 0.005))
    A.socket('MUZZLE', (0, 0.068, 0.33))
    A.socket('EJECT', (0.03, 0.1, 0.0))
    A.socket('MAG', (0, -0.116, -0.05))
    A.socket('HAND_L', (0, 0.0, 0.14))
    A.socket('HAND_R', (0, 0, 0))
    pistol_actions(A, sl, mg, tg, RELOAD['twintap'], 0.03, fire_len=0.1)


# ------------------------------------------------------------------ SMGs
def smg_bolt_actions(A, bolt, mg, T, travel, fire_len=0.06, mag_kw=None, extra=None, bolt_axis=(0, 0, -1)):
    def idle(t):
        return {bolt.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        k = snap(t, 0.0, fire_len * 0.3, fire_len)
        p = {bolt.name: tuple([tuple(c * travel * k for c in bolt_axis), (0, 0, 0)])}
        if extra:
            p.update(extra('fire', t))
        return p

    def reload(t):
        u = t / T
        rack = bump(u, 0.8, 0.86, 0.95)
        p = {bolt.name: (tuple(c * travel * 1.6 * rack for c in bolt_axis), (0, 0, 0)),
             mg.name: mag_swap(t, T, **(mag_kw or {}))}
        if extra:
            p.update(extra('reload', t))
        return p

    def draw(t):
        k = bump(t, 0.06, 0.14, 0.26)
        return {bolt.name: (tuple(c * travel * 1.6 * k for c in bolt_axis), (0, 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', fire_len, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def grip(p, z, rake=0.25, h=0.13, col='rubber', w=0.044):
    """Raked pistol grip below the receiver, top at y=0.01 centred on z."""
    dz = math.tan(rake) * h
    side(p, [(z - 0.03, 0.012), (z + 0.03, 0.012), (z + 0.026 - dz, -h), (z - 0.03 - dz, -h - 0.004),
             (z - 0.038 - dz * 0.5, -h * 0.5)], w, col, bev=0.006)
    for i in range(3):
        y = -0.03 - i * 0.03
        p.box((0.0, y, z - 0.004 - (-y) * math.tan(rake)), (w + 0.004, 0.008, 0.05), 'gunmetal', bev=0.0,
              hull=False, rot=(rake, 0, 0))


def guard(p, z0, z1, y=-0.03):
    p.box((0, y, (z0 + z1) / 2), (0.012, 0.008, z1 - z0), 'gunmetal', bev=0.0)
    p.box((0, (y + 0.004) / 2 + 0.002, z1), (0.012, abs(y) + 0.008, 0.008), 'gunmetal', bev=0.0)


def buzz(fam):
    A = fam.asset('WPN_BUZZ', budget=2000)
    body = A.part('Body')
    # boxy stamped receiver, vented barrel shroud, wire stock, stick mag well
    side(body, [(-0.12, 0.0), (0.14, 0.0), (0.14, 0.085), (0.12, 0.1), (-0.1, 0.1), (-0.12, 0.08)], 0.056,
         'chrome', bev=0.005, seg=2)
    side(body, [(-0.12, -0.012), (0.12, -0.012), (0.12, 0.012), (-0.12, 0.012)], 0.06, 'gunmetal', bev=0.004)
    zcyl(body, 0.13, 0.3, 0.028, 'gunmetal', y=0.05, n=10, bev=0.004)
    for i in range(4):
        body.box((0, 0.05, 0.155 + i * 0.038), (0.06, 0.016, 0.014), 'ink', bev=0.0, hull=False, wear=False)
    zcyl(body, 0.3, 0.33, 0.016, 'midsteel', y=0.05, n=8, bev=0.0)
    bore(body, 0.331, 0.01, y=0.05)
    grip(body, -0.035)
    guard(body, -0.005, 0.06)
    body.box((0, -0.025, 0.1), (0.05, 0.05, 0.06), 'gunmetal', bev=0.005)
    body.box((0, 0.112, 0.1), (0.008, 0.024, 0.01), 'gunmetal', bev=0.0)
    body.box((0, 0.11, -0.08), (0.03, 0.02, 0.014), 'gunmetal', bev=0.0)
    body.tube([(0.02, 0.06, -0.12), (0.02, 0.06, -0.3), (0.02, -0.04, -0.3), (0.02, -0.03, -0.12)], 0.007,
              'gunmetal', n=4, sym=True)
    body.box((0, 0.01, -0.3), (0.05, 0.11, 0.02), 'rubber', bev=0.004)
    stripe(body, -0.08, 0.11, 0.075, 0.0285)
    body.box((0.0295, 0.04, -0.04), (0.003, 0.016, 0.03), 'teal', bev=0.0, hull=False, wear=False)
    body.box((0.03, 0.075, 0.03), (0.004, 0.024, 0.06), 'ink', bev=0.0, hull=False, wear=False)
    bolt = A.part('Bolt', 'bolt')
    bolt.box((0.0, 0.0, 0.0), (0.03, 0.014, 0.014), 'amber', bev=0.003)
    bolt.box((-0.01, 0.0, 0.0), (0.012, 0.01, 0.05), 'midsteel', bev=0.0, hull=False)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.022, 0.0), (0.022, 0.0), (0.03, -0.17), (-0.016, -0.17)], 0.03, 'gunmetal', bev=0.004)
    side(mag, [(-0.022, -0.17), (0.034, -0.17), (0.034, -0.185), (-0.022, -0.185)], 0.036, 'amber', bev=0.003)
    for i in range(3):
        mag.box((0.0155, -0.04 - i * 0.04, 0.003 + i * 0.002), (0.002, 0.012, 0.03), 'midsteel', bev=0.0,
                hull=False, wear=False, sym=True)
    A.place(body)
    bl = A.place(bolt, (0.04, 0.07, 0.02))
    mg = A.place(mag, (0.0, -0.05, 0.1))
    A.socket('MUZZLE', (0, 0.05, 0.33))
    A.socket('EJECT', (0.032, 0.075, 0.03))
    A.socket('MAG', (0, -0.05, 0.1))
    A.socket('HAND_L', (0, -0.1, 0.1))
    A.socket('HAND_R', (0, 0, 0))
    smg_bolt_actions(A, bl, mg, RELOAD['buzz'], 0.03, fire_len=0.065,
                     mag_kw={'drop': (0.0, -0.24, 0.03), 'tilt': 0.2})


def whisk(fam):
    A = fam.asset('WPN_WHISK', budget=2000)
    body = A.part('Body')
    # compact upright machine pistol: tall receiver, forward-raked mag, folding stub stock
    side(body, [(-0.1, 0.0), (0.12, 0.0), (0.13, 0.075), (0.1, 0.1), (-0.08, 0.1), (-0.1, 0.08)], 0.058,
         'chrome', bev=0.006, seg=2)
    side(body, [(-0.1, -0.012), (0.12, -0.012), (0.12, 0.014), (-0.1, 0.014)], 0.062, 'gunmetal', bev=0.004)
    zcyl(body, 0.12, 0.23, 0.02, 'gunmetal', y=0.045, n=10, bev=0.003)
    body.box((0, 0.045, 0.235), (0.05, 0.05, 0.03), 'gunmetal', bev=0.006)
    for i in range(3):
        body.box((0, 0.045 + (i - 1) * 0.013, 0.252), (0.04, 0.005, 0.004), 'ink', bev=0.0, hull=False, wear=False)
    bore(body, 0.251, 0.01, y=0.045)
    grip(body, -0.03, rake=0.2)
    guard(body, -0.005, 0.05)
    body.box((0, 0.112, 0.08), (0.008, 0.022, 0.01), 'gunmetal', bev=0.0)
    body.box((0, 0.112, -0.06), (0.03, 0.02, 0.014), 'gunmetal', bev=0.0)
    body.box((0, 0.04, -0.13), (0.04, 0.05, 0.06), 'gunmetal', bev=0.006)
    body.box((0, 0.04, -0.17), (0.05, 0.075, 0.016), 'rubber', bev=0.004)
    stripe(body, -0.06, 0.1, 0.08, 0.0295)
    body.box((0.03, 0.04, 0.1), (0.003, 0.016, 0.02), 'teal', bev=0.0, hull=False, wear=False)
    bolt = A.part('Bolt', 'bolt')
    bolt.box((0.0, 0.0, 0.0), (0.016, 0.03, 0.014), 'amber', bev=0.003)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.02, 0.0), (0.02, 0.0), (0.06, -0.16), (0.022, -0.165)], 0.03, 'gunmetal', bev=0.004)
    side(mag, [(0.018, -0.162), (0.066, -0.16), (0.068, -0.174), (0.016, -0.176)], 0.036, 'amber', bev=0.003)
    A.place(body)
    bl = A.place(bolt, (0.0, 0.11, 0.0))
    mg = A.place(mag, (0.0, -0.01, 0.11))
    A.socket('MUZZLE', (0, 0.045, 0.255))
    A.socket('EJECT', (0.032, 0.07, 0.04))
    A.socket('MAG', (0, -0.01, 0.11))
    A.socket('HAND_L', (0, -0.06, 0.12))
    A.socket('HAND_R', (0, 0, 0))
    smg_bolt_actions(A, bl, mg, RELOAD['whisk'], 0.025, fire_len=0.055,
                     mag_kw={'drop': (0.0, -0.22, 0.08), 'tilt': -0.3})


def hornet(fam):
    A = fam.asset('WPN_HORNET', budget=2000)
    body = A.part('Body')
    # slim precision SMG: long integral shroud with ribs, top optic rail, skeleton stock
    side(body, [(-0.11, 0.0), (0.12, 0.0), (0.12, 0.08), (0.1, 0.092), (-0.09, 0.092), (-0.11, 0.075)], 0.048,
         'chrome', bev=0.005, seg=2)
    side(body, [(-0.11, -0.012), (0.12, -0.012), (0.12, 0.012), (-0.11, 0.012)], 0.052, 'gunmetal', bev=0.004)
    zcyl(body, 0.12, 0.33, 0.026, 'gunmetal', y=0.045, n=10, bev=0.004)
    for i in range(5):
        zcyl(body, 0.14 + i * 0.04, 0.152 + i * 0.04, 0.029, 'midsteel', y=0.045, n=10, bev=0.0, hull=False)
    zcyl(body, 0.33, 0.35, 0.02, 'gunmetal', y=0.045, n=8, bev=0.002)
    bore(body, 0.351, 0.009, y=0.045)
    grip(body, -0.03, rake=0.22)
    guard(body, -0.005, 0.055)
    body.box((0, 0.1, 0.0), (0.03, 0.012, 0.2), 'gunmetal', bev=0.002)
    for i in range(6):
        body.box((0, 0.107, -0.08 + i * 0.032), (0.032, 0.004, 0.008), 'ink', bev=0.0, hull=False, wear=False)
    body.box((0, 0.125, 0.0), (0.03, 0.03, 0.07), 'gunmetal', bev=0.004)
    body.box((0, 0.125, 0.036), (0.022, 0.022, 0.003), 'teal', bev=0.0, hull=False, wear=False)
    side(body, [(-0.11, 0.07), (-0.27, 0.06), (-0.29, 0.03), (-0.29, -0.05), (-0.26, -0.05), (-0.25, 0.03),
                (-0.11, 0.035)], 0.03, 'gunmetal', bev=0.004)
    body.box((0, -0.01, -0.29), (0.036, 0.1, 0.016), 'rubber', bev=0.004)
    body.box((0, -0.035, 0.17), (0.034, 0.06, 0.04), 'rubber', bev=0.006)
    stripe(body, -0.08, 0.11, 0.07, 0.0245)
    bolt = A.part('Bolt', 'bolt')
    bolt.box((0.0, 0.0, 0.0), (0.028, 0.012, 0.012), 'amber', bev=0.003)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.018, 0.0), (0.018, 0.0), (0.022, -0.15), (-0.014, -0.15)], 0.028, 'gunmetal', bev=0.004)
    side(mag, [(-0.016, -0.15), (0.026, -0.15), (0.026, -0.163), (-0.016, -0.163)], 0.034, 'amber', bev=0.003)
    A.place(body)
    bl = A.place(bolt, (0.036, 0.065, -0.02))
    mg = A.place(mag, (0.0, -0.012, 0.075))
    A.socket('MUZZLE', (0, 0.045, 0.35))
    A.socket('EJECT', (0.026, 0.07, 0.03))
    A.socket('MAG', (0, -0.012, 0.075))
    A.socket('HAND_L', (0, -0.04, 0.17))
    A.socket('HAND_R', (0, 0, 0))
    A.socket('SCOPE', (0, 0.125, 0.0))
    smg_bolt_actions(A, bl, mg, RELOAD['hornet'], 0.03, fire_len=0.075,
                     mag_kw={'drop': (0.0, -0.22, 0.02), 'tilt': 0.25})


# ------------------------------------------------------------------ rifles
def stock(p, z0, z1, ytop, ybot, col='gunmetal', pad='rubber', w=0.04):
    """Skeleton stock: a top strut with a cheek riser, a raked lower strut and a rubber butt pad."""
    t = w * 0.75
    side(p, [(z0, ytop), (z1 + 0.025, ytop - 0.006), (z1 + 0.025, ytop - 0.034), (z0, ytop - 0.04)], t, col,
         bev=0.004)
    side(p, [(z0, ybot + 0.075), (z1 + 0.025, ybot), (z1 + 0.025, ybot + 0.03), (z0, ybot + 0.105)], t, col,
         bev=0.004)
    side(p, [(z0 + 0.03, ytop + 0.002), (z1 + 0.12, ytop + 0.012), (z1 + 0.12, ytop - 0.012),
             (z0 + 0.03, ytop - 0.02)], t * 1.05, pad, bev=0.003, hull=False)
    p.box((0, (ytop + ybot) / 2 - 0.004, z1 + 0.012), (w, ytop - ybot + 0.012, 0.028), pad, bev=0.005)
    p.box((0, (ytop + ybot) / 2 - 0.004, z1 + 0.028), (w * 0.6, 0.02, 0.006), 'amber', bev=0.0, hull=False,
          wear=False)


def rivet(fam):
    A = fam.asset('WPN_RIVET', budget=2500)
    body = A.part('Body')
    # rivet-gun styled assault rifle: riveted side plates, big air-hose fitting, carry handle
    side(body, [(-0.12, -0.01), (0.2, -0.01), (0.2, 0.1), (0.17, 0.118), (-0.1, 0.118), (-0.12, 0.1)], 0.07,
         'chrome', bev=0.006, seg=2)
    side(body, [(-0.12, -0.02), (0.18, -0.02), (0.18, 0.02), (-0.12, 0.02)], 0.074, 'gunmetal', bev=0.005)
    for z in (-0.08, -0.02, 0.04, 0.1, 0.16):
        for y in (0.03, 0.09):
            body.rivet((0.036, y, z), (1, 0, 0), 0.006)
            body.rivet((-0.036, y, z), (-1, 0, 0), 0.006)
    body.box((0, 0.05, 0.27), (0.064, 0.07, 0.16), 'gunmetal', bev=0.008)
    for i in range(3):
        body.box((0, 0.05, 0.22 + i * 0.045), (0.068, 0.04, 0.012), 'ink', bev=0.0, hull=False, wear=False)
    zcyl(body, 0.34, 0.45, 0.014, 'midsteel', y=0.06, n=8, bev=0.0)
    zcyl(body, 0.44, 0.47, 0.022, 'gunmetal', y=0.06, n=8, bev=0.003)
    bore(body, 0.471, 0.009, y=0.06)
    body.box((0, 0.125, 0.0), (0.016, 0.03, 0.18), 'gunmetal', bev=0.004)
    body.box((0, 0.145, 0.0), (0.03, 0.014, 0.2), 'gunmetal', bev=0.004)
    body.box((0, 0.118, 0.36), (0.008, 0.03, 0.01), 'gunmetal', bev=0.0)
    grip(body, -0.04)
    guard(body, -0.01, 0.06)
    stock(body, -0.12, -0.32, 0.1, -0.06)
    zcyl(body, -0.18, -0.12, 0.02, 'amber', y=0.02, x=0.0, n=8, bev=0.0, hull=False)
    body.cyl((0.04, 0.06, 0.14), 0.016, 0.02, 'tangerine', n=8, axis='x', bev=0.0, hull=True)
    stripe(body, -0.1, 0.19, 0.105, 0.0355)
    body.box((0.0355, 0.0, 0.1), (0.003, 0.014, 0.03), 'teal', bev=0.0, hull=False, wear=False)
    bolt = A.part('Bolt', 'bolt')
    bolt.box((0.0, 0.0, 0.0), (0.04, 0.016, 0.018), 'amber', bev=0.004)
    mag = A.part('Mag', 'mag')
    poly = []
    for i in range(5):
        u = i / 4
        poly.append((-0.025 + 0.05 * u * u, -0.17 * u))
    poly2 = [(z + 0.05, y) for (z, y) in reversed(poly)]
    side(mag, poly + poly2, 0.036, 'gunmetal', bev=0.004)
    mag.box((0, -0.175, 0.05), (0.042, 0.016, 0.055), 'amber', bev=0.003)
    for i in range(3):
        mag.box((0.0185, -0.04 - i * 0.04, 0.01 + 0.012 * i), (0.002, 0.014, 0.034), 'midsteel', bev=0.0,
                hull=False, wear=False, sym=True)
    A.place(body)
    bl = A.place(bolt, (0.048, 0.08, -0.02))
    mg = A.place(mag, (0.0, -0.02, 0.07))
    A.socket('MUZZLE', (0, 0.06, 0.47))
    A.socket('EJECT', (0.04, 0.08, 0.02))
    A.socket('MAG', (0, -0.02, 0.07))
    A.socket('HAND_L', (0, -0.02, 0.26))
    A.socket('HAND_R', (0, 0, 0))
    smg_bolt_actions(A, bl, mg, RELOAD['rivet'], 0.04, fire_len=0.1,
                     mag_kw={'drop': (0.0, -0.26, 0.04), 'tilt': 0.3})


def triplet(fam):
    A = fam.asset('WPN_TRIPLET', budget=2500)
    body = A.part('Body')
    side(body, [(-0.12, -0.01), (0.2, -0.01), (0.2, 0.11), (0.16, 0.13), (-0.1, 0.13), (-0.12, 0.11)], 0.078,
         'chrome', bev=0.006, seg=2)
    side(body, [(-0.12, -0.02), (0.18, -0.02), (0.18, 0.02), (-0.12, 0.02)], 0.08, 'gunmetal', bev=0.005)
    zcyl(body, 0.2, 0.24, 0.05, 'gunmetal', y=0.07, n=12, bev=0.005)
    zcyl(body, 0.4, 0.44, 0.052, 'gunmetal', y=0.07, n=12, bev=0.005)
    zcyl(body, 0.24, 0.4, 0.012, 'midsteel', y=0.07, n=6, bev=0.0, hull=False)
    body.box((0, 0.14, 0.02), (0.03, 0.014, 0.22), 'gunmetal', bev=0.003)
    body.box((0, 0.155, 0.08), (0.028, 0.03, 0.06), 'gunmetal', bev=0.004)
    body.box((0, 0.155, 0.11), (0.02, 0.02, 0.003), 'teal', bev=0.0, hull=False, wear=False)
    grip(body, -0.04)
    guard(body, -0.01, 0.06)
    stock(body, -0.12, -0.31, 0.11, -0.05)
    body.box((0, -0.005, 0.3), (0.05, 0.06, 0.08), 'rubber', bev=0.008)
    stripe(body, -0.1, 0.19, 0.11, 0.0395)
    bar = A.part('Barrels', 'barrels')
    for i in range(3):
        a = PI / 2 + i * TAU / 3
        x, y = math.cos(a) * 0.028, math.sin(a) * 0.028
        zcyl(bar, 0.0, 0.27, 0.014, 'chrome', y=y, x=x, n=8, bev=0.002)
        bore(bar, 0.271, 0.008, y=y, x=x)
    zcyl(bar, 0.25, 0.27, 0.045, 'amber', n=12, bev=0.003, hull=False)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.03, 0.0), (0.03, 0.0), (0.035, -0.12), (-0.025, -0.12)], 0.04, 'gunmetal', bev=0.004)
    mag.box((0, -0.125, 0.005), (0.046, 0.016, 0.066), 'amber', bev=0.003)
    A.place(body)
    br = A.place(bar, (0.0, 0.07, 0.2))
    mg = A.place(mag, (0.0, -0.02, 0.08))
    A.socket('MUZZLE', (0, 0.098, 0.47))
    A.socket('EJECT', (0.042, 0.09, 0.02))
    A.socket('MAG', (0, -0.02, 0.08))
    A.socket('HAND_L', (0, -0.03, 0.3))
    A.socket('HAND_R', (0, 0, 0))
    T = RELOAD['triplet']

    def idle(t):
        return {br.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        k = sum(snap(t, s, s + 0.012, s + 0.06) for s in (0.0, 0.06, 0.12))
        return {br.name: ((0, 0, -0.012 * min(1, k)), (0, 0, TAU / 3 * win(t, 0.16, 0.3)))}

    def reload(t):
        u = t / T
        spin = win(u, 0.78, 0.95)
        return {mg.name: mag_swap(t, T, drop=(0.0, -0.22, 0.03)),
                br.name: ((0, 0, 0), (0, 0, TAU * spin))}

    def draw(t):
        return {br.name: ((0, 0, 0), (0, 0, TAU / 3 * win(t, 0.05, 0.28)))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', 0.32, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def scope(p, z0, z1, y, r, col='gunmetal'):
    zcyl(p, z0, z1, r, col, y=y, n=10, bev=0.003)
    zcyl(p, z1 - 0.01, z1 + 0.03, r * 1.3, col, y=y, n=10, r2=r * 1.4, bev=0.003)
    zcyl(p, z0 - 0.03, z0 + 0.01, r * 1.2, col, y=y, n=10, bev=0.003)
    p.cyl((0, y, z1 + 0.031), r * 1.2, 0.004, 'sky', n=10, axis='z', bev=0.0, hull=False, wear=False)
    p.cyl((0, y, (z0 + z1) / 2), r * 1.05, 0.012, 'amber', n=10, axis='z', bev=0.0, hull=False, wear=False)
    p.box((0, y + r + 0.008, (z0 + z1) / 2), (0.016, 0.016, 0.02), col, bev=0.003)
    p.box((0, y - r - 0.01, z0 + 0.04), (0.014, 0.024, 0.02), col, bev=0.0)
    p.box((0, y - r - 0.01, z1 - 0.04), (0.014, 0.024, 0.02), col, bev=0.0)


def longtom(fam):
    A = fam.asset('WPN_LONGTOM', budget=2500)
    body = A.part('Body')
    side(body, [(-0.1, -0.01), (0.16, -0.01), (0.16, 0.095), (0.14, 0.108), (-0.08, 0.108), (-0.1, 0.095)], 0.06,
         'chrome', bev=0.005, seg=2)
    side(body, [(-0.1, -0.02), (0.36, -0.02), (0.38, 0.03), (0.16, 0.03), (-0.1, 0.03)], 0.066, 'wood', bev=0.006)
    zcyl(body, 0.16, 0.62, 0.016, 'midsteel', y=0.06, n=8, bev=0.0)
    zcyl(body, 0.6, 0.68, 0.026, 'gunmetal', y=0.06, n=8, bev=0.004)
    for i in range(3):
        body.box((0, 0.06, 0.62 + i * 0.02), (0.056, 0.008, 0.008), 'ink', bev=0.0, hull=False, wear=False)
    bore(body, 0.681, 0.009, y=0.06)
    scope(body, -0.04, 0.12, 0.155, 0.024)
    grip(body, -0.04, rake=0.3, col='wood')
    guard(body, -0.01, 0.06)
    stock(body, -0.1, -0.34, 0.105, -0.07, col='wood')
    body.box((0, 0.11, -0.2), (0.042, 0.02, 0.1), 'wood_dark', bev=0.004)
    stripe(body, -0.08, 0.15, 0.085, 0.0305)
    body.box((0.0, 0.03, 0.36), (0.06, 0.03, 0.02), 'teal', bev=0.0, hull=False, wear=False)
    bolt = A.part('Bolt', 'bolt')
    bolt.box((0, 0, 0), (0.044, 0.014, 0.016), 'amber', bev=0.004)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.026, 0.0), (0.026, 0.0), (0.028, -0.07), (-0.024, -0.07)], 0.036, 'gunmetal', bev=0.004)
    mag.box((0, -0.074, 0.002), (0.042, 0.012, 0.058), 'amber', bev=0.003)
    A.place(body)
    bl = A.place(bolt, (0.05, 0.075, -0.03))
    mg = A.place(mag, (0.0, -0.02, 0.06))
    A.socket('MUZZLE', (0, 0.06, 0.68))
    A.socket('EJECT', (0.032, 0.08, 0.0))
    A.socket('MAG', (0, -0.02, 0.06))
    A.socket('SCOPE', (0, 0.155, 0.0))
    A.socket('HAND_L', (0, -0.02, 0.26))
    A.socket('HAND_R', (0, 0, 0))
    smg_bolt_actions(A, bl, mg, RELOAD['longtom'], 0.045, fire_len=0.2,
                     mag_kw={'drop': (0.0, -0.2, 0.03), 'tilt': 0.3})


def brick(fam):
    A = fam.asset('WPN_BRICK', budget=2500)
    body = A.part('Body')
    # heavy belt-fed brick: slab receiver, finned barrel jacket, carry handle, bipod legs folded
    side(body, [(-0.13, -0.03), (0.18, -0.03), (0.2, 0.1), (0.17, 0.13), (-0.11, 0.13), (-0.13, 0.11)], 0.09,
         'gunmetal', bev=0.008, seg=2)
    body.box((0, 0.065, 0.02), (0.094, 0.03, 0.26), 'chrome', bev=0.004, hull=False)
    zcyl(body, 0.18, 0.4, 0.04, 'chrome', y=0.06, n=10, bev=0.004)
    for i in range(5):
        zcyl(body, 0.2 + i * 0.04, 0.214 + i * 0.04, 0.046, 'gunmetal', y=0.06, n=10, bev=0.0, hull=False)
    zcyl(body, 0.4, 0.47, 0.018, 'midsteel', y=0.06, n=8, bev=0.0)
    zcyl(body, 0.46, 0.5, 0.028, 'gunmetal', y=0.06, n=8, bev=0.004)
    bore(body, 0.501, 0.011, y=0.06)
    body.tube([(0, 0.13, -0.05), (0, 0.19, -0.02), (0, 0.19, 0.08), (0, 0.13, 0.11)], 0.012, 'rubber', n=6)
    for s in (-1, 1):
        body.box((s * 0.02, 0.018, 0.36), (0.012, 0.012, 0.16), 'midsteel', bev=0.0, rot=(0.1, 0, 0))
    grip(body, -0.05, w=0.05)
    guard(body, -0.015, 0.06)
    stock(body, -0.13, -0.33, 0.12, -0.06, w=0.06)
    stripe(body, -0.1, 0.17, 0.11, 0.0455)
    body.box((0.0455, 0.02, 0.12), (0.003, 0.02, 0.04), 'teal', bev=0.0, hull=False, wear=False)
    lid = A.part('Lid', 'lid')
    side(lid, [(0.0, 0.0), (0.2, 0.0), (0.2, 0.012), (0.0, 0.016)], 0.08, 'chrome', bev=0.003)
    lid.box((0, 0.018, 0.17), (0.02, 0.012, 0.03), 'amber', bev=0.0)
    mag = A.part('Mag', 'mag')
    # side-hung ammo box with a short belt of brass
    mag.box((0, 0, 0), (0.07, 0.12, 0.13), 'olive', bev=0.008)
    mag.box((0.036, 0.0, 0.0), (0.004, 0.06, 0.08), 'paper', bev=0.0, hull=False, wear=False)
    mag.box((0.0, 0.065, 0.0), (0.074, 0.012, 0.134), 'olive_dark', bev=0.003)
    for i in range(4):
        mag.cyl((0.035 + i * 0.008, 0.07 + i * 0.004, 0.0), 0.007, 0.05, 'gold', n=6, axis='z', bev=0.0,
                hull=False, wear=False)
    A.place(body)
    ld = A.place(lid, (0.0, 0.13, -0.08))
    mg = A.place(mag, (-0.085, -0.01, 0.06))
    A.socket('MUZZLE', (0, 0.06, 0.5))
    A.socket('EJECT', (0.05, 0.06, 0.04))
    A.socket('MAG', (-0.085, -0.01, 0.06))
    A.socket('HAND_L', (0, 0.0, 0.27))
    A.socket('HAND_R', (0, 0, 0))
    T = RELOAD['brick']

    def idle(t):
        return {ld.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        return {ld.name: ((0, 0.003 * snap(t, 0, 0.02, 0.1), 0), (-0.03 * snap(t, 0, 0.02, 0.1), 0, 0)),
                mg.name: ((0.004 * snap(t, 0, 0.03, 0.12), 0, 0), (0, 0, 0.04 * snap(t, 0, 0.03, 0.12)))}

    def reload(t):
        u = t / T
        open_ = win(u, 0.05, 0.15) * (1 - win(u, 0.78, 0.86))
        dl, dr = mag_swap(t, T, drop=(-0.06, -0.24, 0.0), out=(0.18, 0.38), inn=(0.5, 0.72), tilt=0.0)
        return {ld.name: ((0, 0, 0), (-1.1 * open_ + 0.05 * bump(u, 0.86, 0.88, 0.94), 0, 0)),
                mg.name: (dl, (0, 0, 0.6 * (dl[1] / -0.24)))}

    def draw(t):
        return {ld.name: ((0, 0, 0), (-0.25 * bump(t, 0.04, 0.12, 0.24), 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', 0.12, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def needle(fam):
    A = fam.asset('WPN_NEEDLE', budget=3000)
    body = A.part('Body')
    # long bolt-action sniper: thumbhole stock, fluted barrel, big comic scope, muzzle brake
    side(body, [(-0.09, 0.0), (0.12, 0.0), (0.12, 0.08), (0.1, 0.09), (-0.07, 0.09), (-0.09, 0.08)], 0.05,
         'chrome', bev=0.005, seg=2)
    side(body, [(-0.1, -0.02), (0.32, -0.02), (0.34, 0.025), (0.12, 0.03), (-0.1, 0.03)], 0.06, 'teal_dark',
         bev=0.006)
    zcyl(body, 0.12, 0.58, 0.015, 'gunmetal', y=0.05, n=8, bev=0.0)
    for a in range(4):
        aa = a * PI / 2 + PI / 4
        body.box((math.cos(aa) * 0.0145, 0.05 + math.sin(aa) * 0.0145, 0.35), (0.004, 0.004, 0.36), 'ink', bev=0.0,
                 hull=False, wear=False, rot=(0, 0, aa))
    body.box((0, 0.05, 0.6), (0.05, 0.03, 0.06), 'gunmetal', bev=0.005)
    for i in range(3):
        body.box((0.0, 0.05, 0.583 + i * 0.017), (0.054, 0.016, 0.006), 'ink', bev=0.0, hull=False, wear=False)
    bore(body, 0.631, 0.008, y=0.05)
    scope(body, -0.06, 0.16, 0.14, 0.03)
    body.box((0.0, 0.142, 0.05), (0.008, 0.06, 0.008), 'amber', bev=0.0, hull=False, wear=False)
    side(body, [(-0.1, 0.06), (-0.36, 0.05), (-0.37, -0.07), (-0.3, -0.07), (-0.22, -0.02), (-0.1, -0.03)],
         0.044, 'teal_dark', bev=0.006)
    body.box((0, 0.0, -0.18), (0.05, 0.04, 0.05), 'ink', bev=0.0, hull=False, wear=False)
    body.box((0, -0.005, -0.366), (0.05, 0.13, 0.018), 'rubber', bev=0.004)
    grip(body, -0.05, rake=0.32, col='rubber')
    guard(body, -0.015, 0.05)
    stripe(body, -0.07, 0.11, 0.07, 0.0255)
    bolt = A.part('Bolt', 'bolt')
    # bolt handle: knob on a lever, pivots up then slides back
    bolt.cyl((0.0, 0.0, -0.02), 0.009, 0.08, 'chrome', n=6, axis='z', bev=0.0, hull=False)
    bolt.tube([(0.0, 0.0, 0.0), (0.04, -0.005, 0.0), (0.055, -0.03, 0.0)], 0.006, 'chrome', n=5)
    bolt.sphere((0.058, -0.036, 0.0), 0.013, 'amber', u=8, v=5)
    mag = A.part('Mag', 'mag')
    side(mag, [(-0.024, 0.0), (0.024, 0.0), (0.024, -0.05), (-0.024, -0.05)], 0.034, 'gunmetal', bev=0.004)
    mag.box((0, -0.054, 0.0), (0.04, 0.012, 0.054), 'amber', bev=0.003)
    A.place(body)
    bl = A.place(bolt, (0.026, 0.07, -0.04))
    mg = A.place(mag, (0.0, -0.02, 0.05))
    A.socket('MUZZLE', (0, 0.05, 0.63))
    A.socket('EJECT', (0.03, 0.08, -0.01))
    A.socket('MAG', (0, -0.02, 0.05))
    A.socket('SCOPE', (0, 0.14, 0.02))
    A.socket('HAND_L', (0, 0.0, 0.22))
    A.socket('HAND_R', (0, 0, 0))
    T = RELOAD['needle']

    def cycle(t, t0, dur):
        lift = bump(t, t0, t0 + dur * 0.2, t0 + dur * 0.95)
        back = bump(t, t0 + dur * 0.2, t0 + dur * 0.45, t0 + dur * 0.75)
        return ((0, 0, -0.07 * back), (0, 0, 1.2 * lift))

    def idle(t):
        return {bl.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        return {bl.name: cycle(t, 0.12, 0.36)}

    def reload(t):
        u = t / T
        p = {mg.name: mag_swap(t, T, drop=(0.0, -0.2, 0.02), out=(0.25, 0.42), inn=(0.55, 0.74))}
        lift = win(u, 0.05, 0.12) * (1 - win(u, 0.88, 0.95))
        back = win(u, 0.12, 0.2) * (1 - win(u, 0.8, 0.88))
        p[bl.name] = ((0, 0, -0.07 * back), (0, 0, 1.2 * lift))
        return p

    def draw(t):
        return {bl.name: cycle(t, 0.0, 0.3)}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', 0.48, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def cancannon(fam):
    A = fam.asset('WPN_CANCANNON', budget=3000)
    body = A.part('Body')
    # shoulder tube built from a giant soup can: ribbed tube, flared muzzle, rear breech hatch,
    # front grip, flip-up ladder sight; loads a Can rocket at the back
    zcyl(body, -0.22, 0.44, 0.085, 'can', y=0.09, n=14, bev=0.0)
    for z in (-0.16, -0.06, 0.04, 0.14, 0.24, 0.34):
        zcyl(body, z, z + 0.014, 0.089, 'can_dark', y=0.09, n=14, bev=0.0, hull=False, caps=False)
    zcyl(body, 0.06, 0.2, 0.0875, 'label', y=0.09, n=14, bev=0.0, hull=False, caps=False)
    zcyl(body, 0.12, 0.135, 0.0885, 'amber', y=0.09, n=14, bev=0.0, hull=False, caps=False)
    zcyl(body, 0.44, 0.5, 0.09, 'gunmetal', y=0.09, n=14, r2=0.11, bev=0.004)
    body.cyl((0, 0.09, 0.501), 0.085, 0.004, 'ink', n=14, axis='z', bev=0.0, hull=False, wear=False)
    zcyl(body, -0.26, -0.22, 0.095, 'gunmetal', y=0.09, n=14, bev=0.004)
    grip(body, 0.0, rake=0.2, w=0.046)
    guard(body, -0.03, 0.03)
    body.box((0, 0.0, 0.0), (0.05, 0.03, 0.12), 'gunmetal', bev=0.005)
    body.box((0, -0.01, 0.22), (0.04, 0.1, 0.05), 'rubber', bev=0.006, rot=(-0.2, 0, 0))
    body.box((0, 0.02, 0.22), (0.05, 0.04, 0.07), 'gunmetal', bev=0.004)
    body.box((0.0, 0.2, 0.3), (0.03, 0.05, 0.012), 'gunmetal', bev=0.0)
    body.box((0.0, 0.215, 0.3), (0.016, 0.016, 0.014), 'teal', bev=0.0, hull=False, wear=False)
    body.box((0.0, 0.185, -0.05), (0.03, 0.03, 0.03), 'gunmetal', bev=0.0)
    body.box((0.0905, 0.09, 0.0), (0.01, 0.06, 0.12), 'gunmetal', bev=0.003, hull=False)
    body.bolt((0.096, 0.09, 0.0), (1, 0, 0), 0.01)
    hatch = A.part('Hatch', 'hatch')
    hatch.cyl((0, -0.09, 0.0), 0.09, 0.018, 'gunmetal', n=14, axis='z', bev=0.004)
    hatch.box((0, -0.09, -0.012), (0.06, 0.012, 0.012), 'amber', bev=0.0)
    hatch.cyl((0.0, 0.0, 0.0), 0.012, 0.04, 'midsteel', n=6, axis='x', bev=0.0, hull=False)
    mag = A.part('Mag', 'mag')
    # the Can rocket sitting in the breech (only its rear is visible at rest)
    zcyl(mag, -0.12, 0.08, 0.07, 'tin', n=12, bev=0.004)
    zcyl(mag, -0.06, 0.02, 0.0705, 'label', n=12, bev=0.0, hull=False, caps=False)
    mag.cyl((0, 0, -0.121), 0.05, 0.004, 'amber', n=10, axis='z', bev=0.0, hull=False, wear=False)
    A.place(body)
    ht = A.place(hatch, (0.0, 0.18, -0.27))
    mg = A.place(mag, (0.0, 0.09, -0.12))
    A.socket('MUZZLE', (0, 0.09, 0.5))
    A.socket('EJECT', (0.0, 0.09, -0.27))
    A.socket('MAG', (0, 0.09, -0.2))
    A.socket('HAND_L', (0, -0.04, 0.22))
    A.socket('HAND_R', (0, 0, 0))
    T = RELOAD['cancannon']

    def idle(t):
        return {ht.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        return {ht.name: ((0, 0, 0), (-0.15 * snap(t, 0.0, 0.03, 0.3), 0, 0)),
                mg.name: ((0, 0, 0.6 * win(t, 0.0, 0.05)), (0, 0, 0))}

    def reload(t):
        u = t / T
        op = win(u, 0.04, 0.16) * (1 - win(u, 0.8, 0.9))
        come = 1 - win(u, 0.35, 0.72)
        return {ht.name: ((0, 0, 0), (-1.9 * op, 0, 0)),
                mg.name: ((0.0, -0.18 * come, -0.25 * come), (0.7 * come, 0, 0.2 * come))}

    def draw(t):
        return {ht.name: ((0, 0, 0), (-0.3 * bump(t, 0.04, 0.12, 0.25), 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', 0.4, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


def scrapper(fam):
    A = fam.asset('WPN_SCRAPPER', budget=2500)
    body = A.part('Body')
    # pump scrap-gun: stubby receiver, wide bore barrel over a tube mag, side shell caddy
    side(body, [(-0.1, -0.01), (0.12, -0.01), (0.12, 0.1), (0.1, 0.115), (-0.08, 0.115), (-0.1, 0.1)], 0.07,
         'chrome', bev=0.006, seg=2)
    side(body, [(-0.1, -0.02), (0.12, -0.02), (0.12, 0.02), (-0.1, 0.02)], 0.074, 'gunmetal', bev=0.005)
    zcyl(body, 0.12, 0.46, 0.026, 'gunmetal', y=0.075, n=10, bev=0.003)
    zcyl(body, 0.42, 0.48, 0.032, 'gunmetal', y=0.075, n=10, bev=0.004)
    bore(body, 0.481, 0.02, y=0.075)
    zcyl(body, 0.12, 0.42, 0.017, 'midsteel', y=0.025, n=8, bev=0.0)
    body.box((0, 0.105, 0.46), (0.012, 0.016, 0.012), 'amber', bev=0.0)
    for i in range(4):
        body.cyl((0.0385, 0.04, -0.06 + i * 0.03), 0.011, 0.05, 'red', n=6, axis='y', bev=0.0, hull=False)
        body.cyl((0.0385, 0.012, -0.06 + i * 0.03), 0.012, 0.012, 'gold', n=6, axis='y', bev=0.0, hull=False)
    body.box((0.036, 0.03, -0.015), (0.004, 0.06, 0.13), 'rubber', bev=0.0, hull=False)
    grip(body, -0.04)
    guard(body, -0.01, 0.05)
    stock(body, -0.1, -0.3, 0.1, -0.06, col='wood')
    stripe(body, -0.08, 0.11, 0.1, 0.0355)
    body.box((-0.0355, 0.06, 0.0), (0.003, 0.02, 0.04), 'teal', bev=0.0, hull=False, wear=False)
    pump = A.part('Pump', 'pump')
    zcyl(pump, -0.06, 0.06, 0.03, 'wood', n=10, bev=0.006)
    for i in range(4):
        zcyl(pump, -0.045 + i * 0.03, -0.035 + i * 0.03, 0.032, 'wood_dark', n=10, bev=0.0, hull=False, caps=False)
    mag = A.part('Mag', 'mag')
    mag.cyl((0, 0, 0), 0.013, 0.05, 'red', n=8, axis='z', bev=0.002, hull=False)
    mag.cyl((0, 0, -0.03), 0.014, 0.012, 'gold', n=8, axis='z', bev=0.0, hull=False)
    A.place(body)
    pm = A.place(pump, (0.0, 0.025, 0.3))
    mg = A.place(mag, (0.0, -0.02, 0.06))
    A.socket('MUZZLE', (0, 0.075, 0.48))
    A.socket('EJECT', (0.04, 0.08, 0.04))
    A.socket('MAG', (0, -0.02, 0.06))
    A.socket('HAND_L', (0, 0.0, 0.3))
    A.socket('HAND_R', (0, 0, 0))
    T = RELOAD['scrapper']

    def idle(t):
        return {pm.name: ((0, 0, 0), (0, 0, 0))}

    def fire(t):
        return {pm.name: ((0, 0, -0.07 * bump(t, 0.1, 0.2, 0.34)), (0, 0, 0))}

    def reload(t):
        u = t / T
        k = win(u, 0.1, 0.55)
        return {mg.name: ((0.0, -0.08 * (1 - k), 0.0 - 0.02 * (1 - k)), (0.5 * (1 - k), 0, 0)),
                pm.name: ((0, 0, 0), (0, 0, 0))}

    def draw(t):
        return {pm.name: ((0, 0, -0.07 * bump(t, 0.04, 0.14, 0.27)), (0, 0, 0))}
    A.action('Idle', 2.0, idle, loop=True, step=30)
    A.action('Fire', 0.36, fire)
    A.action('Reload', T, reload, step=2)
    A.action('Draw', 0.3, draw)


# ------------------------------------------------------------------ melee
def katana(fam):
    A = fam.asset('WPN_KATANA', budget=900)
    body = A.part('Body')
    # wrapped hilt, square guard, a long paper-white blade with a hamon line, gently curved
    zcyl(body, -0.2, 0.06, 0.017, 'ink', n=6, bev=0.0)
    for i in range(6):
        z = -0.17 + i * 0.04
        body.box((0, 0, z), (0.038, 0.038, 0.012), 'tangerine', bev=0.0, hull=False, wear=False, rot=(0, 0, PI / 4))
    zcyl(body, -0.215, -0.2, 0.02, 'amber', n=6, bev=0.0)
    body.box((0, 0, 0.075), (0.085, 0.07, 0.012), 'amber', bev=0.004, rot=(0, 0, PI / 4))
    zcyl(body, 0.08, 0.1, 0.02, 'gunmetal', n=6, bev=0.0)
    # blade as one curved prism in the (z, y) plane, edge on -y; the blade sweeps out to the
    # screen right (local -x) and rises so it never points down the lens (weapons.js swing poses)
    body.frame(M_at((0, 0, 0.09), (-0.06, -0.55, 0)) @ M_at((0, 0, -0.09)))
    L = 0.82
    top, bot = [], []
    for i in range(9):
        u = i / 8
        z = 0.1 + L * u
        curve = 0.06 * u * u
        w = 0.034 * (1 - 0.35 * u)
        top.append((z, curve + w * 0.5))
        bot.append((z, curve - w * 0.5))
    tip = (0.1 + L + 0.05, 0.06 + 0.012)
    side(body, top + [tip] + list(reversed(bot)), 0.007, 'paper', bev=0.0, side_col='chrome')
    hamon = [(z, y - 0.004) for (z, y) in bot[1:-1]]
    for i in range(len(hamon) - 1):
        a, b = hamon[i], hamon[i + 1]
        mz, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.006
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        body.box((0, my, mz), (0.009, 0.004, math.hypot(b[0] - a[0], b[1] - a[1])), 'sky', bev=0.0, hull=False,
                 wear=False, rot=(-ang, 0, 0))
    body.frame(None)
    bn = A.place(body)
    tipM = M_at((0, 0, 0.09), (-0.06, -0.55, 0)) @ M_at((0, 0, -0.09))
    A.socket('MUZZLE', tuple(tipM @ Vector((0, 0.07, 0.97))))
    A.socket('HAND_R', (0, 0, 0))
    A.socket('HAND_L', (0, 0, -0.12))
    A.action('Idle', 2.0, lambda t: {bn.name: ((0, 0, 0), (0, 0, 0))}, loop=True, step=30)


def fireaxe(fam):
    A = fam.asset('WPN_FIREAXE', budget=1000)
    body = A.part('Body')
    # hickory haft with a taped grip, red head with a wide bit and a pick, steel edge
    zcyl(body, -0.2, 0.62, 0.02, 'wood', n=6, bev=0.0)
    zcyl(body, -0.2, -0.04, 0.0225, 'tape', n=6, bev=0.0, hull=False, caps=False)
    zcyl(body, -0.22, -0.2, 0.026, 'gunmetal', n=6, bev=0.0)
    side(body, [(0.5, 0.03), (0.62, 0.03), (0.66, 0.02), (0.68, 0.22), (0.6, 0.24), (0.58, 0.07), (0.5, 0.07)], 0.03,
         'red', bev=0.005, side_col='red')
    side(body, [(0.5, -0.03), (0.62, -0.03), (0.64, -0.13), (0.62, -0.15), (0.5, -0.06)], 0.026, 'red', bev=0.004)
    side(body, [(0.66, 0.02), (0.685, 0.02), (0.705, 0.235), (0.68, 0.24)], 0.016, 'chrome', bev=0.0)
    body.box((0, 0.0, 0.56), (0.034, 0.07, 0.12), 'gunmetal', bev=0.005)
    body.box((0.0155, 0.12, 0.62), (0.003, 0.03, 0.05), 'paper', bev=0.0, hull=False, wear=False, sym=True)
    body.bolt((0.018, 0.0, 0.56), (1, 0, 0), 0.008)
    bn = A.place(body)
    A.socket('MUZZLE', (0, 0.12, 0.7))
    A.socket('HAND_R', (0, 0, 0))
    A.socket('HAND_L', (0, 0, -0.12))
    A.action('Idle', 2.0, lambda t: {bn.name: ((0, 0, 0), (0, 0, 0))}, loop=True, step=30)


# ------------------------------------------------------------------ throwables, projectiles
def throwables(fam):
    A = fam.asset('THR_FRAG', budget=400)
    p = A.part('Body')
    p.lathe((0, 0, 0), [(0, -0.06), (0.044, -0.06), (0.048, -0.054), (0.048, 0.054), (0.044, 0.06), (0, 0.06)], None,
            n=10, cols=['gunmetal', 'gunmetal_edge', 'olive', 'gunmetal_edge', 'gunmetal'])
    p.lathe((0, 0, 0), [(0.0485, -0.01), (0.0485, 0.012)], None, n=10, cols=['amber'], hull=False)
    p.box((0.02, 0.068, 0), (0.016, 0.016, 0.036), 'gunmetal', bev=0.0)
    p.torus((0.034, 0.072, 0), 0.014, 0.003, 'chrome', n=6, m=3, rot=(PI / 2, 0, 0), hull=False)
    p.box((0.05, 0.03, 0), (0.006, 0.06, 0.016), 'chrome', bev=0.0, hull=False)
    A.place(p)
    A2 = fam.asset('THR_FLASH', budget=400)
    q = A2.part('Body')
    q.lathe((0, 0, 0), [(0, -0.06), (0.04, -0.06), (0.044, -0.054), (0.044, 0.054), (0.04, 0.06), (0, 0.06)], None,
            n=10, cols=['paper', 'paper_edge', 'paper', 'paper_edge', 'teal'])
    for y in (-0.03, 0.0, 0.03):
        q.lathe((0, 0, 0), [(0.0445, y - 0.006), (0.0445, y + 0.006)], None, n=10, cols=['ink'], hull=False)
    q.box((0.018, 0.068, 0), (0.016, 0.016, 0.032), 'gunmetal', bev=0.0)
    q.box((0.046, 0.03, 0), (0.006, 0.06, 0.016), 'amber', bev=0.0, hull=False)
    A2.place(q)
    R = fam.asset('PRJ_ROCKET', budget=300)
    r = R.part('Body')
    zcyl(r, -0.12, 0.08, 0.05, 'tin', n=8, bev=0.0)
    r.cyl((0, 0, 0.13), 0.05, 0.1, 'red', n=8, r2=0.0, axis='z', bev=0.0)
    zcyl(r, -0.06, 0.02, 0.0505, 'label', n=8, bev=0.0, hull=False, caps=False)
    r.box((0, 0, -0.12), (0.15, 0.008, 0.06), 'gunmetal', bev=0.0)
    r.box((0, 0, -0.12), (0.008, 0.15, 0.06), 'gunmetal', bev=0.0)
    R.place(r)
    J = fam.asset('PRJ_JAR', budget=300)
    j = J.part('Body')
    j.lathe((0, 0, 0), [(0, -0.12), (0.12, -0.12), (0.14, -0.08), (0.14, 0.08), (0.11, 0.12), (0.115, 0.13),
                        (0.115, 0.16), (0, 0.16)], None, n=8,
            cols=['jar_dark', 'jar', 'jar', 'jar', 'cream', 'cream', 'cream'])
    J.place(j)
    B = fam.asset('PRJ_BOLT', budget=300)
    b = B.part('Body')
    zcyl(b, -0.13, 0.13, 0.012, 'gunmetal', n=6, bev=0.0)
    b.cyl((0, 0, 0.17), 0.022, 0.08, 'amber', n=6, r2=0.0, axis='z', bev=0.0)
    b.box((0, 0, -0.12), (0.06, 0.006, 0.04), 'amber', bev=0.0)
    B.place(b)


# ------------------------------------------------------------------ gloves
def gloves(fam):
    A = fam.asset('ARMS', budget=3000)
    # right glove closed around a pistol grip (origin = grip centre, grip raked ~15 deg)
    g = A.part('GloveR')
    g.box((-0.004, -0.03, -0.042), (0.06, 0.1, 0.05), 'gunmetal', bev=0.012, seg=2, rot=(0.25, 0, 0))
    for i in range(3):
        y = -0.022 - i * 0.028
        g.box((0.0, y, 0.03 - (y + 0.02) * 0.25), (0.058, 0.024, 0.05), 'gunmetal', bev=0.01, rot=(0.25, 0, 0))
        g.box((0.0, y, 0.058 - (y + 0.02) * 0.25), (0.06, 0.018, 0.012), 'gunmetal_edge', bev=0.0, hull=False,
              rot=(0.25, 0, 0))
    g.box((0.0, -0.002, 0.06), (0.02, 0.018, 0.06), 'gunmetal', bev=0.008, rot=(0.05, 0, 0))
    g.box((-0.03, 0.02, 0.0), (0.024, 0.022, 0.07), 'gunmetal', bev=0.009, rot=(0.0, 0.25, 0))
    g.box((-0.004, -0.03, -0.074), (0.064, 0.06, 0.012), 'rubber', bev=0.004, hull=False, rot=(0.25, 0, 0))
    g.cyl((-0.01, -0.06, -0.1), 0.042, 0.05, 'gunmetal', n=10, rot=(PI / 2 - 0.5, 0, 0), bev=0.006)
    g.cyl((-0.01, -0.064, -0.106), 0.044, 0.016, 'amber', n=10, rot=(PI / 2 - 0.5, 0, 0), bev=0.0, hull=False,
          wear=False)
    g.cyl((-0.014, -0.13, -0.24), 0.046, 0.22, 'teal_dark', n=10, rot=(PI / 2 - 0.5, 0, 0), bev=0.006)
    # left support glove, palm up under a fore grip (origin = contact point)
    l = A.part('GloveL')
    l.box((0.0, -0.03, 0.0), (0.075, 0.03, 0.08), 'gunmetal', bev=0.012, seg=2)
    for i in range(4):
        z = -0.025 + i * 0.019
        l.box((0.04, -0.008, z), (0.02, 0.05, 0.017), 'gunmetal', bev=0.006, rot=(0, 0, -0.3))
    l.box((-0.038, -0.01, 0.02), (0.02, 0.04, 0.05), 'gunmetal', bev=0.006, rot=(0, 0, 0.3))
    l.cyl((-0.0, -0.05, -0.06), 0.04, 0.05, 'gunmetal', n=10, rot=(PI / 2 - 0.4, 0, 0), bev=0.006)
    l.cyl((-0.0, -0.1, -0.17), 0.044, 0.2, 'teal_dark', n=10, rot=(PI / 2 - 0.4, 0, 0), bev=0.006)
    l.cyl((-0.0, -0.054, -0.066), 0.042, 0.014, 'amber', n=10, rot=(PI / 2 - 0.4, 0, 0), bev=0.0, hull=False,
          wear=False)
    # right fist around a horizontal handle along z (melee)
    f = A.part('FistR')
    f.box((0.0, 0.0, 0.0), (0.06, 0.07, 0.08), 'gunmetal', bev=0.014, seg=2)
    for i in range(4):
        f.box((0.0, -0.032, -0.03 + i * 0.02), (0.064, 0.02, 0.018), 'gunmetal_edge', bev=0.006, hull=False)
    f.box((0.028, 0.03, 0.01), (0.02, 0.02, 0.06), 'gunmetal', bev=0.006)
    f.cyl((0.0, 0.01, -0.07), 0.042, 0.05, 'gunmetal', n=10, axis='z', bev=0.006)
    f.cyl((0.0, 0.01, -0.076), 0.044, 0.014, 'amber', n=10, axis='z', bev=0.0, hull=False, wear=False)
    f.cyl((0.0, 0.01, -0.125), 0.046, 0.05, 'teal_dark', n=10, axis='z', bev=0.006)
    A.place(g)
    A.place(l, (0, 0, 0), name='ARMS_GloveL')
    A.place(f, (0, 0, 0), name='ARMS_FistR')
    A.socket('HAND_R', (0, 0, 0))
    A.socket('HAND_L', (0, 0, 0))


# ------------------------------------------------------------------ pickups (brief 3.2: in fps-weapons)
def pickups(fam):
    # Chip: a teal hex-bolt coin with a Paper face highlight (the studio's hex device)
    A = fam.asset('PKP_GEM_CHIP', budget=60)
    p = A.part('Body')
    hexa = [(0.12 * math.cos(PI / 6 + k * PI / 3), 0.12 * math.sin(PI / 6 + k * PI / 3)) for k in range(6)]
    p.prism((0, 0, 0), hexa, 0.04, 'teal', axis='y', bev=0.0, side='teal_dark')
    p.prism((0, 0.021, 0), [(x * 0.55, z * 0.55) for (x, z) in hexa], 0.002, 'mint', axis='y', bev=0.0, hull=False)
    A.place(p)
    # Shard: a pink crystal with a small side crystal
    A = fam.asset('PKP_GEM_SHARD', budget=120)
    p = A.part('Body')
    p.lathe((0, 0, 0), [(0, -0.22), (0.09, -0.05), (0.09, 0.05), (0, 0.22)], None, n=6,
            cols=['shard_dark', 'shard', 'shard_hi'], sharp=20,
            face_col=lambda k, a: 'paper' if (k == 1 and 0.0 < (a % TAU) < 1.1) else None)
    p.lathe((0.08, -0.07, 0.02), [(0, -0.1), (0.04, -0.02), (0.04, 0.02), (0, 0.1)], None, n=5,
            cols=['shard_dark', 'shard', 'shard_hi'], sharp=20, rot=(0.0, 0.0, -0.6))
    A.place(p)
    # Core: a faceted gold gem in an amber ring
    A = fam.asset('PKP_GEM_CORE', budget=200)
    p = A.part('Body')
    p.lathe((0, 0, 0), [(0, -0.2), (0.15, -0.03), (0.16, 0.0), (0.12, 0.07), (0, 0.08)], None, n=8,
            cols=['gold_dark', 'gold', 'gold_hi', 'paper'], sharp=20)
    p.torus((0, 0, 0), 0.2, 0.018, 'amber', n=12, m=3, hull=False)
    A.place(p)
    # Ammo box: Ammo Blue steel case, lid, Paper label, latch, brass rounds
    A = fam.asset('PKP_AMMO', budget=300)
    p = A.part('Body')
    p.box((0, 0.1, 0), (0.5, 0.2, 0.3), 'ammo', bev=0.02)
    p.box((0, 0.215, 0), (0.52, 0.04, 0.32), 'ammo_dark', bev=0.01)
    p.box((0, 0.11, 0.152), (0.22, 0.09, 0.006), 'paper', bev=0.0, hull=False, wear=False)
    p.box((0, 0.11, 0.156), (0.16, 0.02, 0.004), 'amber', bev=0.0, hull=False, wear=False)
    p.box((0, 0.2, 0.165), (0.06, 0.05, 0.02), 'gunmetal', bev=0.0, hull=False)
    for x in (-0.11, 0.0, 0.11):
        p.cyl((x, 0.27, -0.06), 0.03, 0.08, 'gold', n=6, bev=0.0)
    A.place(p)
    # Health can: Health Green can with a Paper cross and a pull ring
    A = fam.asset('PKP_HEALTH', budget=300)
    p = A.part('Body')
    p.lathe((0, 0, 0), [(0, 0), (0.15, 0), (0.165, 0.02), (0.165, 0.3), (0.15, 0.32), (0, 0.32)], None, n=10,
            cols=['tin', 'tin_edge', 'health', 'tin_edge', 'tin'])
    p.box((0, 0.17, 0.162), (0.05, 0.16, 0.012), 'paper', bev=0.0, hull=False, wear=False)
    p.box((0, 0.17, 0.162), (0.16, 0.05, 0.012), 'paper', bev=0.0, hull=False, wear=False)
    p.torus((0.04, 0.33, 0.0), 0.035, 0.008, 'chrome', n=6, m=3, hull=False)
    A.place(p)
    # Grenade crate: Tangerine crate with Gunmetal bands and two Frag Cans on top
    A = fam.asset('PKP_CRATE', budget=300)
    p = A.part('Body')
    p.box((0, 0.12, 0), (0.6, 0.24, 0.4), 'tangerine', bev=0.02)
    p.box((0, 0.12, 0), (0.62, 0.05, 0.42), 'gunmetal', bev=0.0, hull=False)
    p.box((0, 0.12, 0.205), (0.12, 0.12, 0.006), 'ink', bev=0.0, hull=False, wear=False)
    for x in (-0.12, 0.12):
        p.cyl((x, 0.3, 0.0), 0.06, 0.12, 'olive', n=8, bev=0.0)
        p.cyl((x, 0.3, 0.0), 0.062, 0.02, 'amber', n=8, bev=0.0, hull=False, wear=False)
    A.place(p)
    # Weapon pedestal: Gunmetal plinth, Amber band, Paper plate, Pop Teal ring, hex bolts
    A = fam.asset('PKP_PEDESTAL', budget=600)
    p = A.part('Body')
    p.cyl((0, 0.175, 0), 0.55, 0.35, 'gunmetal', n=12, r2=0.5, bev=0.0)
    p.cyl((0, 0.22, 0), 0.535, 0.05, 'amber', n=12, bev=0.0, hull=False, wear=False, caps=False)
    p.cyl((0, 0.38, 0), 0.45, 0.06, 'paper', n=12, bev=0.012)
    p.torus((0, 0.415, 0), 0.4, 0.03, 'teal', n=14, m=3, hull=False)
    for k in range(6):
        a = k * TAU / 6
        p.rivet((0.5 * math.cos(a), 0.3, 0.5 * math.sin(a)), (math.cos(a), 0.5, math.sin(a)), 0.03, 'chrome')
    A.place(p)


WEAPONS = [pip, handcannon, twintap, buzz, whisk, hornet, rivet, triplet, longtom, brick, needle, cancannon,
           katana, fireaxe, scrapper, throwables, gloves, pickups]


def build(only=None):
    fam = Family('weapons', 'fps-weapons.glb', hull=0.006, bev=0.004, ao_dist=0.035)
    for fn in WEAPONS:
        if only and fn.__name__ not in only:
            continue
        fn(fam)
    return fam
