"""
fps-bots.glb: the eight trash robots (brief 3.2, 5.7).

Every robot is split into rigid parts for instancing (brief 4.6): Body plus
Leg / Lid / Gun / Shield / Rotor / Stack / Arm parts, each a mesh node pivoted
at its hinge, axle or hip. Multi-instance parts (four legs) are nodes that
share one mesh. Sockets: CORE (weak point), GUN (muzzle), LAMP (alert light).

Rules (brief 2.6): built from trash, faceless, no eyes, no pairs of dots;
sensors are single bars and slots. Heights and core heights follow
src/data/enemies.js so the hit capsule and the core sphere match the model.

Actions per robot (<ROBOT>_<Action>): Idle (loop), Walk (one gait cycle,
phase-driven by the game), Windup (normalised 1 s, rescaled to the robot's
windup time), Attack, Hit, Death (its last frame is the corpse silhouette).
"""
import math
from inklib import Family

PI = math.pi
TAU = 2 * PI


def S(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def win(t, a, b):
    """0 before a, eases to 1 at b."""
    if b <= a:
        return 1.0 if t >= b else 0.0
    return S((t - a) / (b - a))


def bump(t, a, m, b):
    """0 -> 1 (at m) -> 0 (at b)."""
    if t <= a or t >= b:
        return 0.0
    if t < m:
        return S((t - a) / (m - a))
    return 1.0 - S((t - m) / (b - m))


def osc(t, period, ph=0.0):
    return math.sin(TAU * (t / period + ph))


def Z():
    return ((0, 0, 0), (0, 0, 0))


def about(pivot, dr):
    """dloc that makes the rotation dr (YXZ Euler) turn about pivot instead of the origin."""
    from mathutils import Euler, Vector
    P = Vector(pivot)
    return tuple(P - Euler(dr, 'YXZ').to_matrix() @ P)


def addv(a, b):
    return tuple(a[i] + b[i] for i in range(3))


# ------------------------------------------------------------------ shared details
def sensor_bar(p, at, w, h=0.035, depth=0.03, col='amber'):
    """Single horizontal sensor slot in a dark bezel, facing +Z."""
    x, y, z = at
    p.box((x, y, z), (w + 0.04, h + 0.03, depth), 'gunmetal', bev=0.0, hull=False)
    p.box((x, y, z + depth * 0.5), (w, h, 0.012), col, bev=0.0, hull=False, wear=False)


def core_window(p, at, w, h, bars=3, col='amber', frame='gunmetal', depth=0.04, normal_rot=(0, 0, 0),
                horizontal=False):
    """Weak-point vent: a framed amber core cell behind ink bars, facing local +Z
    (normal_rot turns it). Placed off the front centre line so no layout reads as a face."""
    from mathutils import Vector, Euler
    R = Euler(normal_rot, 'XYZ').to_matrix()
    o = Vector(at)

    def P(dx, dy, dz):
        return tuple(o + R @ Vector((dx, dy, dz)))
    p.box(P(0, 0, 0), (w + 0.05, h + 0.05, depth), frame, bev=0.0, hull=False, rot=normal_rot)
    p.box(P(0, 0, depth * 0.45), (w, h, 0.01), col, bev=0.0, hull=False, wear=False, rot=normal_rot)
    for i in range(bars):
        if horizontal:
            by = -h / 2 + h * (i + 1) / (bars + 1)
            p.box(P(0, by, depth * 0.6), (w + 0.01, 0.014, 0.014), 'ink', bev=0.0, hull=False, wear=False,
                  rot=normal_rot)
        else:
            bx = -w / 2 + w * (i + 1) / (bars + 1)
            p.box(P(bx, 0, depth * 0.6), (0.014, h + 0.01, 0.014), 'ink', bev=0.0, hull=False, wear=False,
                  rot=normal_rot)


def core_on_can(p, r, y, ang, w, h, bars=3, tilt=0.0):
    """core_window on a can wall of radius r, ang radians from the front toward +X."""
    core_window(p, (r * math.sin(ang), y, r * math.cos(ang)), w, h, bars=bars,
                normal_rot=(tilt, ang, 0), horizontal=h > w)


def helix(a, b, radius, turns, steps):
    """Points of a coil spring from a to b."""
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    ax = (b - a)
    L = ax.length
    d = ax.normalized()
    ref = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    u = d.cross(ref).normalized()
    v = d.cross(u).normalized()
    pts = []
    for i in range(steps + 1):
        t = i / steps
        ang = TAU * turns * t
        rr = radius if 0 < i < steps else radius * 0.4
        pts.append(tuple(a + d * (L * t) + (u * math.cos(ang) + v * math.sin(ang)) * rr))
    return pts


def antenna(p, base, tip, r=0.008, light=0.026):
    p.tube([base, tip], r, 'gunmetal', n=4, hull=True)
    p.box(tip, (light * 1.6, light, light), 'amber', bev=0.0, hull=True, wear=False)


# ------------------------------------------------------------------ crawler
def crawler(fam):
    A = fam.asset('BOT_CRAWLER', budget=1200)
    body = A.part('Body', 'body')
    # dented tin can, open top, rolled beads, a rust-orange label with a torn patch
    prof = [(0, 0.30), (0.26, 0.30), (0.30, 0.33), (0.30, 0.41), (0.286, 0.43), (0.30, 0.45),
            (0.30, 0.67), (0.286, 0.69), (0.30, 0.71), (0.30, 0.83), (0.27, 0.86), (0.245, 0.83),
            (0, 0.80)]
    cols = ['tin_dark', 'tin', 'tin', 'tin_dark', 'tin_dark', 'rust', 'tin_dark', 'tin_dark', 'tin',
            'tin_edge', 'tin_dark', 'gunmetal']

    def fc(k, a):
        u = (a % TAU) / TAU
        if k == 5 and 0.62 < u < 0.72:
            return 'tin'          # torn label shows bare tin
        if k == 5 and 0.72 <= u < 0.75:
            return 'cream'        # curled paper edge
        if k == 2 and 0.1 < u < 0.22:
            return 'rust'
        if k == 8 and 0.45 < u < 0.55:
            return 'rust'
        return None
    body.lathe((0, 0, 0), prof, None, n=9, cols=cols, jitter=0.005, seed=11,
               dent=(-0.9, 0.58, 0.04, 0.08), face_col=fc, phase=0.17)
    # cream stripe printed round the label
    body.lathe((0, 0, 0), [(0.303, 0.59), (0.303, 0.615)], None, n=9, cols=['cream'], hull=False,
               phase=0.17, sharp=80)
    # weak point: a vertical vent on the right shoulder, the core glowing in the open top
    core_on_can(body, 0.29, 0.56, 0.95, 0.07, 0.15, bars=3)
    body.cyl((0, 0.83, 0.0), 0.12, 0.05, 'amber', n=8, bev=0.0, hull=False, wear=False)
    sensor_bar(body, (-0.04, 0.785, 0.285), 0.13, h=0.026, depth=0.025)
    # leg hubs: crimped bottle caps bolted to the can
    for k in range(4):
        th = PI / 4 + k * PI / 2
        x, z = 0.29 * math.cos(th), 0.29 * math.sin(th)
        body.cyl((x, 0.38, z), 0.06, 0.04, 'red', n=6, rot=(0, -th, -PI / 2), bev=0.0, hull=False)
    # pull-tab antenna at the back, rivets on the bottom bead
    antenna(body, (0.0, 0.86, -0.2), (0.05, 1.02, -0.27))

    lid = A.part('Lid', 'lid')
    poly = []
    for i in range(12):
        a = TAU * i / 12
        r = 0.19 if i == 3 else 0.245       # one torn notch where the opener stopped
        poly.append((r * math.cos(a), 0.24 + r * math.sin(a)))
    lid.prism((0, 0, 0.0), poly, 0.016, 'tin', axis='y', bev=0.0, side='tin_edge')
    lid.box((0, 0.012, 0.14), (0.06, 0.012, 0.09), 'tin_dark', bev=0.003, hull=False)

    leg = A.part('Leg', 'leg')
    # hip knuckle, a short strut out to the knee, a coil spring down to a bottle-cap foot
    leg.box((0.07, 0.035, 0.0), (0.16, 0.05, 0.05), 'midsteel', bev=0.0, rot=(0, 0, 0.45))
    coil = helix((0.15, 0.06, 0.0), (0.24, -0.32, 0.0), 0.034, 2.5, 8)
    leg.tube(coil, 0.013, 'chrome', n=3, hull=False)
    from inklib import prim_cyl, M_at, look_rot
    from mathutils import Matrix, Vector
    core = prim_cyl(0.028, 0.028, 0.4, 4, 0)
    d = Vector((0.09, -0.38, 0.0))
    R = look_rot(d) @ Matrix.Rotation(PI / 2, 4, 'X')
    leg.hull_only(core, Matrix.Translation(Vector((0.195, -0.13, 0))) @ R)
    leg.cyl((0.245, -0.345, 0.0), 0.062, 0.035, 'red', n=6, r2=0.05, bev=0.0)
    A.extras['bot'] = 'crawler'
    body_n = A.place(body)
    lid_n = A.place(lid, (0, 0.855, -0.245), (-0.62, 0, 0.1))
    legs = []
    for k in range(4):
        th = PI / 4 + k * PI / 2
        legs.append(A.place(leg, (0.29 * math.cos(th), 0.38, 0.29 * math.sin(th)), (0, -th, 0), index=k))
    A.attach(lid_n, body_n)
    for n in legs:
        A.attach(n, body_n, 'translate')
    A.socket('CORE', (0, 0.55, 0.3))
    A.socket('GUN', (0, 0.6, 0.32))
    A.socket('LAMP', (0.05, 1.03, -0.27))

    def legpose(t, cyc, amp_lift, amp_swing):
        out = {}
        for k, n in enumerate(legs):
            ph = 0.5 * (k % 2)
            s = osc(t, cyc, ph)
            lift = max(0.0, osc(t, cyc, ph + 0.25)) * amp_lift
            out[n.name] = ((0, 0, 0), (0, s * amp_swing, lift))
        return out

    def idle(t):
        p = legpose(t, 2.0, 0.04, 0.05)
        p[body_n.name] = ((0, 0.01 * osc(t, 1.0), 0), (0.03 * osc(t, 2.0), 0, 0.03 * osc(t, 2.0, 0.25)))
        p[lid_n.name] = ((0, 0, 0), (0.08 * osc(t, 0.5), 0, 0.04 * osc(t, 0.7)))
        return p

    def walk(t):
        p = legpose(t, 1.0, 0.35, 0.42)
        p[body_n.name] = ((0, 0.03 * abs(osc(t, 1.0)), 0), (0.08, 0.06 * osc(t, 1.0), 0.07 * osc(t, 1.0, 0.25)))
        p[lid_n.name] = ((0, 0, 0), (0.18 * osc(t, 0.5), 0, 0.06 * osc(t, 1.0)))
        return p

    def windup(t):
        c = win(t, 0.0, 0.7)
        sh = 0.02 * osc(t, 0.06) * win(t, 0.4, 0.9)
        p = {}
        for k, n in enumerate(legs):
            p[n.name] = ((0, 0, 0), (0, 0.15 * (1 if k % 2 else -1) * c, -0.35 * c))
        p[body_n.name] = ((sh, -0.1 * c, -0.05 * c), (-0.32 * c, 0, 0))
        p[lid_n.name] = ((0, 0, 0), (-0.5 * c + 0.1 * osc(t, 0.08) * c, 0, 0))
        return p

    def attack(t):
        lunge = bump(t, 0.0, 0.1, 0.4)
        p = {}
        for k, n in enumerate(legs):
            back = k in (1, 2)
            p[n.name] = ((0, 0, 0), (0, 0.4 * lunge * (1 if k % 2 else -1), (0.5 if back else -0.2) * lunge))
        p[body_n.name] = ((0, 0.05 * lunge, 0.22 * lunge), (0.55 * lunge, 0, 0))
        p[lid_n.name] = ((0, 0, 0), (1.1 * bump(t, 0.05, 0.12, 0.3) - 0.3 * lunge, 0, 0))
        return p

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        p = {}
        for i, n in enumerate(legs):
            p[n.name] = ((0, 0, 0), (0, 0.3 * k * (1 if i % 2 else -1), 0.4 * k))
        p[body_n.name] = ((0, 0.04 * k, -0.06 * k), (-0.35 * k, 0, 0.12 * k))
        p[lid_n.name] = ((0, 0, 0), (-0.4 * k, 0, 0))
        return p

    def death(t):
        d = win(t, 0.0, 0.5)
        p = {}
        for i, n in enumerate(legs):
            p[n.name] = ((0, 0, 0), (0, 0.25 * d * (1 if i % 2 else -1), (-0.7 if i in (0, 1) else 0.6) * d))
        p[body_n.name] = ((0.12 * d, -0.08 * d, 0), (0.2 * d, 0, 1.25 * d))
        p[lid_n.name] = ((0, 0, 0), (0.9 * d, 0, 0.3 * d))
        return p
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 1.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.4, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ gunner
def gunner(fam):
    A = fam.asset('BOT_GUNNER', budget=2000)
    body = A.part('Body', 'body')
    # wheelie bin: tapered shell, rim lip, ribs, kick plate, axle housing
    body.box((0, 0.66, 0), (0.6, 1.08, 0.58), 'bin', bev=0.025, seg=2, taper=(1.14, 1.12))
    body.box((0, 1.21, 0.0), (0.72, 0.06, 0.7), 'bin_dark', bev=0.015)
    for x in (-0.18, 0.0, 0.18):
        body.box((x, 0.62, 0.3), (0.05, 0.78, 0.04), 'bin_edge', bev=0.01, hull=False,
                 rot=(-0.06, 0, 0))
    body.box((0, 0.14, 0.3), (0.56, 0.12, 0.04), 'gunmetal', bev=0.01, hull=False)
    body.box((0, 0.14, -0.27), (0.66, 0.16, 0.12), 'gunmetal', bev=0.015)
    body.cyl((0, 0.11, -0.3), 0.025, 0.8, 'chrome', n=6, axis='x', bev=0.0, hull=False)
    # dents and a sticker patch, shoulder pipe mount on the right
    body.box((0.17, 0.78, 0.33), (0.12, 0.09, 0.012), 'bubblegum', bev=0.0, hull=False, wear=False,
             rot=(-0.07, 0, 0.15))
    for r in (0.7, -0.7):   # duct-tape X patching a split on the left side
        body.box((-0.338, 0.55, 0.05), (0.012, 0.26, 0.06), 'tape', bev=0.0, hull=False, wear=False,
                 rot=(r, 0, 0.06))
    body.box((0.355, 1.02, 0.04), (0.07, 0.18, 0.2), 'gunmetal', bev=0.012, hull=True)
    core_window(body, (-0.19, 1.0, 0.335), 0.07, 0.17, bars=3, normal_rot=(-0.07, 0, 0), horizontal=True)
    body.tube([(0.3, 0.8, -0.2), (0.43, 0.84, -0.16), (0.46, 1.02, -0.12)], 0.022, 'rubber', n=5, hull=True)
    for z in (-0.18, 0.18):
        body.rivet((0.33, 1.1, z), (1, 0, 0), 0.012)
        body.rivet((-0.33, 1.1, z), (-1, 0, 0), 0.012)
    body.rivet_line((-0.2, 0.24, 0.32), (0.2, 0.24, 0.32), (0, 0, 1), 3, r=0.011)
    antenna(body, (-0.24, 1.24, -0.3), (-0.28, 1.46, -0.36))

    lid = A.part('Lid', 'lid')
    lid.box((0, 0.035, 0.36), (0.74, 0.07, 0.74), 'bin', bev=0.02, seg=2)
    lid.box((0, 0.075, 0.36), (0.6, 0.02, 0.6), 'bin_edge', bev=0.01, hull=False)
    lid.box((0, 0.0, 0.73), (0.5, 0.06, 0.05), 'bin_dark', bev=0.012)
    lid.cyl((0, 0.0, 0.0), 0.03, 0.7, 'gunmetal', n=6, axis='x', bev=0.0)
    lid.box((0, 0.1, 0.12), (0.3, 0.04, 0.05), 'bin_dark', bev=0.01, hull=False)
    # a newspaper page caught under the lid
    lid.prism((-0.2, -0.02, 0.72), [(-0.12, 0.0), (0.14, 0.0), (0.1, -0.12), (0.02, -0.08), (-0.08, -0.14)], 0.006,
              'paper', axis='z', bev=0.0, rot=(0.2, 0.0, 0.1), hull=False)
    sensor_bar(lid, (0.1, 0.0, 0.765), 0.2, h=0.026, depth=0.02)

    gun = A.part('Gun', 'gun')
    # shoulder turret: hinge knuckle, boxy receiver, pipe barrel with a funnel muzzle,
    # a soup-can drum on top, taped joint and a cocking lever
    gun.cyl((0, 0, 0), 0.06, 0.1, 'gunmetal', n=8, axis='x', bev=0.01)
    gun.box((0.09, 0.0, 0.08), (0.14, 0.16, 0.32), 'chrome', bev=0.02, seg=1)
    gun.box((0.09, -0.09, 0.02), (0.06, 0.08, 0.08), 'gunmetal', bev=0.01, hull=False)
    gun.cyl((0.09, 0.0, 0.44), 0.042, 0.46, 'midsteel', n=8, axis='z', bev=0.0)
    gun.cyl((0.09, 0.0, 0.69), 0.05, 0.1, 'gunmetal', n=8, r2=0.09, axis='z', bev=0.008)
    gun.cyl((0.09, 0.0, 0.72), 0.072, 0.012, 'amber', n=8, axis='z', bev=0.0, hull=False, wear=False)
    gun.cyl((0.09, 0.0, 0.36), 0.05, 0.08, 'tape', n=8, axis='z', bev=0.0, hull=False, wear=False)
    gun.cyl((0.09, 0.12, 0.08), 0.075, 0.2, 'can', n=10, axis='z', bev=0.012, cap='tin')
    gun.lathe((0.09, 0.12, 0.08), [(0.077, -0.03), (0.077, 0.03)], None, n=10, cols=['cream'], hull=False,
              rot=(PI / 2, 0, 0))
    gun.box((0.17, 0.02, -0.02), (0.03, 0.03, 0.12), 'amber', bev=0.006, hull=False)
    wheel = A.part('Leg', 'leg')
    wheel.cyl((0, 0, 0), 0.12, 0.07, 'rubber', n=10, axis='x', bev=0.015, seg=1)
    wheel.cyl((0.0, 0, 0), 0.06, 0.08, 'midsteel', n=6, axis='x', bev=0.0, hull=False)

    body_n = A.place(body)
    lid_n = A.place(lid, (0, 1.25, -0.36))
    gun_n = A.place(gun, (0.39, 1.02, 0.04))
    wl = A.place(wheel, (-0.36, 0.12, -0.3), index=0)
    wr = A.place(wheel, (0.36, 0.12, -0.3), index=1)
    for n in (lid_n, gun_n, wl, wr):
        A.attach(n, body_n)
    AXLE = (0, 0.12, -0.3)
    A.socket('CORE', (0, 1.0, 0.33))
    A.socket('GUN', (0.48, 1.02, 0.78))
    A.socket('LAMP', (-0.28, 1.47, -0.36))

    def idle(t):
        return {
            body_n.name: ((0, 0, 0), (0.015 * osc(t, 2.0), 0, 0.012 * osc(t, 2.0, 0.3))),
            lid_n.name: ((0, 0, 0), (-0.04 - 0.03 * max(0, osc(t, 1.0)), 0, 0)),
            gun_n.name: ((0, 0, 0), (0.1 + 0.03 * osc(t, 2.0), 0.04 * osc(t, 2.0, 0.2), 0)),
        }

    def walk(t):
        spin = -TAU * t * 1.0
        return {
            body_n.name: (addv(about(AXLE, (-0.12, 0, 0.04 * osc(t, 1.0))), (0, 0.012 * abs(osc(t, 0.5)), 0)),
                          (-0.12, 0, 0.04 * osc(t, 1.0))),
            lid_n.name: ((0, 0, 0), (-0.05 - 0.09 * max(0.0, osc(t, 0.5)), 0, 0)),
            gun_n.name: ((0, 0, 0), (0.08 + 0.04 * osc(t, 0.5), 0.05 * osc(t, 1.0), 0)),
            wl.name: ((0, 0, 0), (spin, 0, 0)),
            wr.name: ((0, 0, 0), (spin, 0, 0)),
        }

    def windup(t):
        c = win(t, 0.0, 0.6)
        return {
            body_n.name: ((0, -0.02 * c, -0.03 * c), (-0.05 * c, 0.0, 0)),
            lid_n.name: ((0, 0, 0), (-0.05 - 0.35 * c + 0.06 * osc(t, 0.12) * c, 0, 0)),
            gun_n.name: ((0, 0, -0.04 * c), (0.1 * (1 - c) - 0.08 * c, 0, 0.05 * osc(t, 0.1) * c)),
        }

    def attack(t):
        k = 0.0
        for s in (0.0, 0.12, 0.24):
            k = max(k, bump(t, s, s + 0.02, s + 0.1))
        return {
            body_n.name: ((0, 0, -0.025 * k), (-0.04 - 0.04 * k, 0, 0)),
            lid_n.name: ((0, 0, 0), (-0.4 - 0.15 * k, 0, 0)),
            gun_n.name: ((0, 0.01 * k, -0.07 * k), (-0.05 - 0.14 * k, 0, 0)),
        }

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        return {
            body_n.name: ((0, 0, -0.03 * k), (-0.22 * k, 0, 0.1 * k)),
            lid_n.name: ((0, 0, 0), (-0.6 * k, 0, 0)),
            gun_n.name: ((0, 0, 0), (0.6 * k, 0.2 * k, 0)),
        }

    def death(t):
        d = win(t, 0.0, 0.55)
        return {
            body_n.name: (about(AXLE, (-1.35 * d, 0, 0.1 * d)), (-1.35 * d, 0, 0.1 * d)),
            lid_n.name: ((0, 0, 0), (-1.2 * d, 0, 0)),
            gun_n.name: ((0, 0, 0), (1.0 * d, 0.4 * d, 0)),
        }
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 1.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.4, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ bomber
def bomber(fam):
    A = fam.asset('BOT_BOMBER', budget=1400)
    body = A.part('Body', 'body')
    prof = [(0, 0.34), (0.25, 0.34), (0.3, 0.38), (0.33, 0.48), (0.335, 0.66), (0.32, 0.76),
            (0.24, 0.88), (0.14, 0.97), (0.11, 1.03), (0.11, 1.1), (0, 1.1)]
    cols = ['bottle_dark', 'bottle', 'bottle', 'label', 'bottle', 'bottle', 'bottle', 'bottle',
            'bottle_hi', 'bottle']

    def fc(k, a):
        if k == 3:
            return 'ink'
        if k == 1 and 1.0 < a % TAU < 1.6:
            return 'bottle_hi'
        return None
    body.lathe((0, 0, 0), prof, None, n=10, cols=cols, face_col=fc, phase=0.1)
    hz = []
    for i in range(18):
        hz.append('amber' if i % 2 == 0 else 'ink')
    body.lathe((0, 0, 0), [(0.336, 0.5), (0.338, 0.64)], None, n=18, cols=['amber'], hull=False, phase=0.1,
               face_col=lambda k, a: 'amber' if int(((a - 0.1) % TAU) / TAU * 18 + 0.01) % 2 == 0 else 'ink')
    # glass highlight streak and crown cap with crimps
    body.box((-0.17, 0.62, 0.27), (0.035, 0.18, 0.012), 'bottle_hi', bev=0.0, hull=False, wear=False,
             rot=(0, -0.55, 0))
    cap = []
    for i in range(16):
        a = TAU * i / 16
        r = 0.135 if i % 2 == 0 else 0.118
        cap.append((r * math.cos(a), r * math.sin(a)))
    body.prism((0, 1.13, 0), cap, 0.06, 'red', axis='y', bev=0.006, side='red')
    # wire cage harness: two hoops and a strap
    body.torus((0, 0.47, 0), 0.338, 0.012, 'gunmetal', n=10, m=3, hull=False)
    body.torus((0, 0.78, 0), 0.32, 0.012, 'gunmetal', n=10, m=3, hull=False)
    body.box((0, 0.63, 0.33), (0.05, 0.32, 0.03), 'gunmetal', bev=0.006, hull=False)
    # fuse wick with a spark star
    body.tube([(0.03, 1.16, 0.0), (0.07, 1.26, -0.02), (0.05, 1.33, -0.07)], 0.011, 'cream', n=4)
    star = []
    for i in range(10):
        a = TAU * i / 10
        r = 0.065 if i % 2 == 0 else 0.026
        star.append((r * math.cos(a), r * math.sin(a)))
    body.prism((0.05, 1.36, -0.08), star, 0.02, 'amber', axis='z', bev=0.0, wear=False)
    core_on_can(body, 0.318, 0.52, -0.95, 0.07, 0.13, bars=3)
    sensor_bar(body, (0, 0.86, 0.26), 0.14, h=0.028, depth=0.025)
    # roller fork
    body.box((0, 0.31, 0), (0.42, 0.07, 0.3), 'gunmetal', bev=0.012)
    body.box((0.22, 0.2, 0), (0.04, 0.2, 0.12), 'gunmetal', bev=0.008, sym=True)
    A_ = body
    roller = A.part('Leg', 'leg')
    roller.cyl((0, 0, 0), 0.17, 0.36, 'rubber', n=10, axis='x', bev=0.02, seg=1)
    roller.cyl((0, 0, 0), 0.176, 0.05, 'amber', n=10, axis='x', bev=0.0, hull=False, wear=False)
    roller.cyl((0.0, 0, 0), 0.07, 0.4, 'midsteel', n=6, axis='x', bev=0.0, hull=False)
    body_n = A.place(body)
    rol_n = A.place(roller, (0, 0.17, 0))
    A.attach(rol_n, body_n, 'translate')
    A.socket('CORE', (0, 0.5, 0.32))
    A.socket('GUN', (0, 0.6, 0.34))
    A.socket('LAMP', (0.05, 1.37, -0.08))

    def idle(t):
        return {body_n.name: ((0, 0, 0), (0.03 * osc(t, 2.0), 0, 0.05 * osc(t, 1.0)))}

    def walk(t):
        dr = (0.16, 0, 0.09 * osc(t, 1.0))
        return {body_n.name: (addv(about((0, 0.17, 0), dr), (0, 0.01 * abs(osc(t, 0.5)), 0)), dr),
                rol_n.name: ((0, 0, 0), (TAU * t, 0, 0))}

    def windup(t):
        c = win(t, 0.0, 0.3)
        sh = osc(t, 0.05) * c
        return {body_n.name: ((0.015 * sh, 0.03 * c * abs(osc(t, 0.1)), 0), (0.05 * sh, 0, 0.12 * sh))}

    def attack(t):
        k = win(t, 0.0, 0.15)
        return {body_n.name: ((0, 0.12 * k, 0), (0, TAU * k * 0.25, 0))}

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        return {body_n.name: ((0, 0, -0.03 * k), (-0.3 * k, 0, 0.15 * k))}

    def death(t):
        d = win(t, 0.0, 0.5)
        return {body_n.name: ((0, 0.0, 0.0), (0, 0, 1.45 * d)), rol_n.name: ((0, 0, 0), (0, 0, 0.3 * d))}
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 1.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.3, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ tosser
def tosser(fam):
    A = fam.asset('BOT_TOSSER', budget=2000)
    body = A.part('Body', 'body')
    body.box((0, 0.34, 0), (0.6, 0.16, 0.84), 'gunmetal', bev=0.02, seg=1)
    body.box((0, 0.44, 0.08), (0.5, 0.06, 0.56), 'jar_dark', bev=0.01)
    # jar hopper with a cream screw lid, ribbed by alternating rings
    prof = [(0, 0.46), (0.22, 0.46), (0.27, 0.5), (0.3, 0.6), (0.3, 0.88), (0.27, 0.95), (0.24, 0.98),
            (0.26, 0.99), (0.26, 1.06), (0.24, 1.08), (0, 1.08)]
    cols = ['jar_dark', 'jar', 'jar', 'jar', 'jar', 'jar_dark', 'cream', 'cream', 'cream_edge', 'cream']

    def fc(k, a):
        if k == 3 and 0.55 < a % TAU < 1.2:
            return 'jar_hi'
        return None
    body.lathe((0, 0, 0.04), prof, None, n=10, cols=cols, face_col=fc, phase=0.15)
    body.lathe((0, 0, 0.04), [(0.304, 0.66), (0.304, 0.8)], None, n=10, cols=['label'], hull=False, phase=0.15)
    core_on_can(body, 0.3, 0.72, -0.9, 0.08, 0.16, bars=3)
    sensor_bar(body, (0, 0.37, 0.43), 0.3, h=0.03)
    # catapult tower and spring
    body.box((0, 0.56, -0.3), (0.2, 0.26, 0.12), 'gunmetal', bev=0.012)
    body.tube([(0, 0.46, -0.42), (0, 0.6, -0.5), (0, 0.66, -0.42)], 0.016, 'chrome', n=4, hull=False)
    body.cyl((0, 0.66, -0.3), 0.035, 0.28, 'midsteel', n=6, axis='x', bev=0.0, hull=False)
    for x in (-0.27, 0.27):
        body.rivet((x, 0.37, 0.42), (0, 0, 1), 0.012)
    antenna(body, (0.24, 0.42, -0.38), (0.28, 0.66, -0.44))

    tread = A.part('Leg', 'leg')
    stad = []
    for i in range(8):
        a = -PI / 2 + PI * i / 7
        stad.append((0.36 + 0.14 * math.cos(a), 0.14 * math.sin(a)))
    for i in range(8):
        a = PI / 2 + PI * i / 7
        stad.append((-0.36 + 0.14 * math.cos(a), 0.14 * math.sin(a)))
    tread.prism((0, 0, 0), stad, 0.16, 'rubber', axis='x', bev=0.015, side='rubber_edge')
    for z in (-0.3, 0.0, 0.3):
        tread.cyl((0.082, 0, z), 0.07, 0.02, 'midsteel', n=8, axis='x', bev=0.0, hull=False)
    arm = A.part('Arm', 'arm')
    arm.box((0, 0.02, 0.32), (0.07, 0.07, 0.68), 'midsteel', bev=0.012)
    arm.cyl((0, 0, 0), 0.05, 0.14, 'gunmetal', n=8, axis='x', bev=0.008)
    # spoon cup: an upturned jar lid on the end
    arm.lathe((0, 0.03, 0.7), [(0, 0.0), (0.14, 0.0), (0.16, 0.06), (0.15, 0.08), (0.125, 0.03), (0, 0.03)],
              None, n=10, cols=['cream', 'cream_edge', 'cream', 'jar_dark', 'jar_dark'], rot=(2.1, 0, 0))
    arm.sphere((0, 0.07, 0.76), 0.1, 'jar', u=8, v=5, hull=True, jitter=0.05, seed=9)
    arm.box((0, -0.05, -0.08), (0.14, 0.12, 0.14), 'tin', bev=0.015)
    body_n = A.place(body)
    tl = A.place(tread, (-0.37, 0.14, 0), index=0)
    tr = A.place(tread, (0.37, 0.14, 0), index=1)
    arm_n = A.place(arm, (0, 0.66, -0.3), (-2.1, 0, 0))
    A.attach(arm_n, body_n)
    A.attach(tl, body_n, 'translate')
    A.attach(tr, body_n, 'translate')
    A.socket('CORE', (0, 0.7, 0.34))
    A.socket('GUN', (0, 1.2, -0.78))
    A.socket('LAMP', (0.28, 0.67, -0.44))

    def idle(t):
        return {body_n.name: ((0, 0.006 * osc(t, 1.0), 0), (0.01 * osc(t, 2.0), 0, 0)),
                arm_n.name: ((0, 0, 0), (0.04 * osc(t, 2.0), 0, 0))}

    def walk(t):
        v = osc(t, 0.25) * 0.006
        return {body_n.name: ((0, v, 0), (0.02 * osc(t, 1.0), 0, 0.02 * osc(t, 0.5))),
                arm_n.name: ((0, 0, 0), (0.08 * osc(t, 0.5), 0, 0)),
                tl.name: ((0, v * 0.5, 0), (0, 0, 0)), tr.name: ((0, -v * 0.5, 0), (0, 0, 0))}

    def windup(t):
        c = win(t, 0.0, 0.8)
        return {arm_n.name: ((0, 0, 0), (-0.4 * c + 0.03 * osc(t, 0.1) * c, 0, 0)),
                body_n.name: ((0, -0.02 * c, 0), (-0.05 * c, 0, 0))}

    def attack(t):
        k = win(t, 0.0, 0.1)
        back = win(t, 0.18, 0.5)
        a = -0.4 * (1 - k) + 1.75 * k * (1 - back)
        return {arm_n.name: ((0, 0, 0), (a, 0, 0)),
                body_n.name: ((0, 0, 0.03 * bump(t, 0.0, 0.08, 0.3)), (0.08 * bump(t, 0.0, 0.08, 0.3), 0, 0))}

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        return {body_n.name: ((0, 0, -0.03 * k), (-0.15 * k, 0, 0.08 * k)), arm_n.name: ((0, 0, 0), (-0.4 * k, 0, 0))}

    def death(t):
        d = win(t, 0.0, 0.5)
        return {body_n.name: ((0, -0.02 * d, 0), (0.25 * d, 0, -0.5 * d)),
                arm_n.name: ((0, 0, 0), (0.9 * d, 0.3 * d, 0)),
                tl.name: ((0, 0, 0), (0, 0, 0.3 * d))}
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 1.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.6, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ shieldbot
def shieldbot(fam):
    A = fam.asset('BOT_SHIELDBOT', budget=2400)
    body = A.part('Body', 'body')
    prof = [(0, 0.3), (0.26, 0.3), (0.3, 0.34), (0.37, 1.2), (0.42, 1.24), (0.42, 1.3), (0.37, 1.3),
            (0.33, 1.24), (0, 1.24)]
    cols = ['steel_dark', 'steel', 'steel', 'gunmetal', 'gunmetal_edge', 'gunmetal', 'steel_dark', 'ink']

    def fc(k, a):
        if k == 2 and 2.6 < a % TAU < 3.2:
            return 'steel_edge'
        return None
    body.lathe((0, 0, 0), prof, None, n=10, cols=cols, jitter=0.006, seed=7,
               dent=(1.0, 0.8, 0.03, 0.12), face_col=fc, phase=0.1)
    for y, r in ((0.55, 0.316), (0.98, 0.35)):
        body.lathe((0, 0, 0), [(r, y - 0.025), (r + 0.012, y), (r, y + 0.025)], None, n=10,
                   cols=['gunmetal', 'gunmetal'], hull=False, phase=0.1)
    for a in (0.5, 1.5, 2.6, 3.7, 4.7, 5.6):
        body.rivet((0.335 * math.cos(a), 0.55, -0.335 * math.sin(a)), (math.cos(a), 0.05, -math.sin(a)), 0.012)
    # bucket handle arc and its ears
    hp = []
    for k in range(9):
        th = PI * k / 8
        hp.append((-0.44 * math.cos(th), 1.24 + 0.3 * math.sin(th), -0.05))
    body.tube(hp, 0.017, 'gunmetal', n=4)
    body.box((0.42, 1.2, -0.05), (0.04, 0.09, 0.06), 'gunmetal', bev=0.008, sym=True, hull=False)
    # side pipe arm mount for the shield, axle block
    body.box((0, 0.24, 0), (0.56, 0.1, 0.2), 'gunmetal', bev=0.012)
    body.box((0.0, 0.8, 0.34), (0.16, 0.16, 0.12), 'gunmetal', bev=0.015)
    core_window(body, (0, 0.9, -0.36), 0.2, 0.1, bars=3, normal_rot=(0, PI, 0))
    sensor_bar(body, (0, 1.12, 0.36), 0.22, h=0.03, depth=0.03)
    antenna(body, (-0.2, 1.24, -0.2), (-0.24, 1.5, -0.28))

    shield = A.part('Shield', 'shield')
    octa = [(0.56 * math.cos(PI / 8 + i * PI / 4), 0.56 * math.sin(PI / 8 + i * PI / 4)) for i in range(8)]
    inner = [(0.47 * math.cos(PI / 8 + i * PI / 4), 0.47 * math.sin(PI / 8 + i * PI / 4)) for i in range(8)]
    shield.prism((0, 0, 0), octa, 0.05, 'paper', axis='z', bev=0.012, side='paper_edge')
    shield.prism((0, 0, 0.03), inner, 0.02, 'tangerine', axis='z', bev=0.006, hull=False)
    # paint scuffs and dents on the face, corner bolts, back brace
    shield.box((0.18, -0.12, 0.042), (0.16, 0.025, 0.004), 'tangerine_edge', bev=0.0, hull=False, wear=False,
               rot=(0, 0, 0.5))
    shield.box((-0.2, 0.2, 0.042), (0.1, 0.02, 0.004), 'tangerine_edge', bev=0.0, hull=False, wear=False,
               rot=(0, 0, -0.3))
    shield.box((0, 0, 0.044), (0.62, 0.07, 0.012), 'paper', bev=0.0, hull=False, wear=False)
    for (x, y) in inner:
        shield.bolt((x * 0.92, y * 0.92, 0.04), (0, 0, 1), 0.016)
    shield.box((0, 0, -0.06), (0.14, 0.4, 0.06), 'gunmetal', bev=0.012, hull=False)
    shield.cyl((0, 0, -0.18), 0.04, 0.24, 'midsteel', n=6, axis='z', bev=0.0, hull=False)
    wheel = A.part('Leg', 'leg')
    wheel.cyl((0, 0, 0), 0.13, 0.08, 'rubber', n=10, axis='x', bev=0.015)
    wheel.cyl((0, 0, 0), 0.06, 0.09, 'steel', n=6, axis='x', bev=0.0, hull=False)
    body_n = A.place(body)
    wl = A.place(wheel, (-0.32, 0.13, 0), index=0)
    wr = A.place(wheel, (0.32, 0.13, 0), index=1)
    sh_n = A.place(shield, (0, 0.78, 0.62))
    A.attach(sh_n, body_n)
    A.attach(wl, body_n, 'translate')
    A.attach(wr, body_n, 'translate')
    A.socket('CORE', (0, 0.9, -0.38))
    A.socket('GUN', (0, 0.78, 0.7))
    A.socket('LAMP', (-0.24, 1.51, -0.28))

    def idle(t):
        return {body_n.name: ((0, 0, 0), (0.012 * osc(t, 2.0), 0.02 * osc(t, 2.0, 0.3), 0)),
                sh_n.name: ((0, 0.01 * osc(t, 2.0), -0.06), (0.04, 0.03 * osc(t, 2.0), 0.02 * osc(t, 2.0, 0.4)))}

    def walk(t):
        spin = TAU * t
        return {body_n.name: ((0, 0.012 * abs(osc(t, 0.5)), 0), (0.05, 0, 0.04 * osc(t, 1.0))),
                sh_n.name: ((0.01 * osc(t, 1.0), 0.03 + 0.012 * abs(osc(t, 0.5)), 0.05),
                            (-0.05, 0.04 * osc(t, 1.0), 0.03 * osc(t, 1.0))),
                wl.name: ((0, 0, 0), (spin, 0, 0)), wr.name: ((0, 0, 0), (spin, 0, 0))}

    def windup(t):
        c = win(t, 0.0, 0.7)
        return {body_n.name: ((0, -0.02 * c, -0.06 * c), (-0.12 * c, 0, 0)),
                sh_n.name: ((0, 0.04 * c, -0.18 * c), (-0.2 * c, 0, 0.04 * osc(t, 0.1) * c))}

    def attack(t):
        k = bump(t, 0.0, 0.1, 0.45)
        return {body_n.name: ((0, 0, 0.1 * k), (0.15 * k, 0, 0)),
                sh_n.name: ((0, 0.02 * k, 0.32 * k), (0.15 * k, 0, 0))}

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        return {body_n.name: ((0, 0, -0.03 * k), (-0.15 * k, 0, 0.1 * k)),
                sh_n.name: ((0, 0, -0.08 * k), (-0.25 * k, 0.1 * k, 0))}

    def death(t):
        d = win(t, 0.0, 0.5)
        return {body_n.name: ((0, 0, 0.1 * d), (1.2 * d, 0, 0.2 * d)),
                sh_n.name: ((0, -0.62 * d, 0.2 * d), (-1.4 * d, 0, 0.2 * d))}
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 1.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.45, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ drone
def drone(fam):
    A = fam.asset('BOT_DRONE', budget=1200)
    body = A.part('Body', 'body')
    prof = [(0, 0.0), (0.16, 0.0), (0.2, 0.04), (0.2, 0.42), (0.17, 0.48), (0.14, 0.5), (0, 0.49)]
    cols = ['tin', 'tin_edge', 'can', 'tin_edge', 'tin', 'tin_dark']

    def fc(k, a):
        if k == 2:
            u = (a % TAU) / TAU
            if 0.05 < u < 0.22:
                return 'paper'
        return None
    body.lathe((0, 0, 0), prof, None, n=9, cols=cols, face_col=fc, phase=0.1, jitter=0.004, seed=5)
    body.lathe((0, 0, 0), [(0.203, 0.18), (0.203, 0.24)], None, n=9, cols=['paper'], hull=False, phase=0.1)
    # pull tab on top, X frame arms and the underslung straw gun
    body.box((0.0, 0.505, 0.05), (0.06, 0.012, 0.1), 'chrome', bev=0.0, hull=False)
    for k in range(4):
        a = PI / 4 + k * PI / 2
        d = (math.cos(a), 0, math.sin(a))
        body.box((0.24 * d[0], 0.46, 0.24 * d[2]), (0.36, 0.03, 0.05), 'gunmetal', bev=0.0,
                 rot=(0, -a, 0))
        body.cyl((0.4 * d[0], 0.46, 0.4 * d[2]), 0.035, 0.05, 'gunmetal', n=6, bev=0.0)
    body.cyl((0, -0.04, 0.12), 0.022, 0.3, 'midsteel', n=6, axis='z', bev=0.0)
    body.box((0, 0.0, 0.0), (0.08, 0.06, 0.12), 'gunmetal', bev=0.0, hull=False)
    # landing skids
    for x in (-0.13, 0.13):
        body.tube([(x, 0.06, -0.14), (x * 1.3, -0.08, -0.12), (x * 1.3, -0.08, 0.12), (x, 0.06, 0.14)], 0.01,
                  'gunmetal', n=4)
    core_on_can(body, 0.2, 0.3, 1.2, 0.06, 0.12, bars=2)
    sensor_bar(body, (0, 0.11, 0.2), 0.12, h=0.025, depth=0.02)
    antenna(body, (-0.05, 0.5, -0.06), (-0.06, 0.62, -0.1), light=0.022)
    rotor = A.part('Rotor', 'rotor')
    rotor.cyl((0, 0.03, 0), 0.03, 0.05, 'gunmetal', n=6, bev=0.0)
    rotor.box((0, 0.055, 0), (0.4, 0.012, 0.07), 'paper', bev=0.0, rot=(0, 0, 0.0))
    rotor.box((0.17, 0.058, 0), (0.06, 0.014, 0.072), 'red', bev=0.0, hull=False, wear=False, sym=True)
    body_n = A.place(body)
    rot_n = []
    for k in range(4):
        a = PI / 4 + k * PI / 2
        rot_n.append(A.place(rotor, (0.4 * math.cos(a), 0.47, 0.4 * math.sin(a)), (0, a, 0), index=k))
    for n in rot_n:
        A.attach(n, body_n)
    A.socket('CORE', (0, 0.3, 0.2))
    A.socket('GUN', (0, -0.04, 0.28))
    A.socket('LAMP', (-0.06, 0.63, -0.1))

    def bank(t, amp):
        return {body_n.name: ((0, 0.02 * osc(t, 2.0), 0), (amp * osc(t, 2.0, 0.25), 0, amp * osc(t, 2.0)))}

    def idle(t):
        p = bank(t, 0.05)
        for k, n in enumerate(rot_n):
            p[n.name] = ((0, 0.004 * osc(t, 0.25, k * 0.25), 0), (0, 0, 0))
        return p

    def walk(t):
        p = {body_n.name: ((0, 0.015 * osc(t, 1.0), 0), (0.18, 0, 0.08 * osc(t, 1.0)))}
        return p

    def windup(t):
        c = win(t, 0.0, 0.6)
        return {body_n.name: ((0, 0.06 * c, -0.04 * c), (-0.22 * c, 0, 0.03 * osc(t, 0.1) * c))}

    def attack(t):
        k = 0.0
        for s in (0.0, 0.1, 0.2):
            k = max(k, bump(t, s, s + 0.02, s + 0.08))
        return {body_n.name: ((0, 0, -0.03 * k), (-0.2 - 0.06 * k, 0, 0))}

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        return {body_n.name: ((0, -0.06 * k, 0), (0.3 * k, 0, 0.45 * k))}

    def death(t):
        d = win(t, 0.0, 0.55)
        p = {body_n.name: ((0, 0, 0), (0.6 * d, TAU * 0.4 * d, 1.8 * d))}
        for k, n in enumerate(rot_n):
            p[n.name] = ((0, -0.03 * d, 0), (0.4 * d * (1 if k % 2 else -1), 0, 0.3 * d))
        return p
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 2.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.3, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ bruiser
def bruiser(fam):
    A = fam.asset('BOT_BRUISER', budget=3200)
    body = A.part('Body', 'body')
    # dumpster: slanted top (taller at the back), heavy rim, fork sleeves, corner posts
    trap = [(-0.6, 0.95), (0.62, 0.95), (0.66, 1.95), (-0.6, 2.18)]
    body.prism((0, 0, 0), trap, 1.6, 'dump', axis='x', bev=0.04, seg=2)
    body.prism((0, 0, 0), [(-0.64, 1.94), (0.7, 1.94), (0.7, 2.0), (-0.64, 2.2), (-0.64, 2.14)], 1.68,
               'dump_dark', axis='x', bev=0.015)
    for x in (-0.86, 0.86):
        body.box((x, 1.42, 0.0), (0.12, 0.2, 1.0), 'gunmetal', bev=0.02)
        body.box((x * 1.01, 1.42, 0.0), (0.06, 0.08, 0.9), 'ink', bev=0.0, hull=False, wear=False)
    for x in (-0.76, 0.76):
        for z in (-0.57, 0.6):
            body.box((x, 1.5, z), (0.1, 1.04, 0.1), 'dump_dark', bev=0.0, hull=False)
    for x in (-0.4, 0.0, 0.4):
        body.box((x, 1.4, 0.63), (0.07, 0.8, 0.05), 'dump_edge', bev=0.012, hull=False)
    # hazard band on the front skirt
    body.box((0, 1.05, 0.63), (1.5, 0.16, 0.04), 'ink', bev=0.006, hull=False, wear=False)
    for i in range(7):
        body.box((-0.63 + i * 0.21, 1.05, 0.655), (0.08, 0.16, 0.012), 'amber', bev=0.0, hull=False,
                 wear=False, rot=(0, 0, 0.6))
    core_window(body, (0.12, 1.36, 0.65), 0.4, 0.16, bars=5)
    sensor_bar(body, (-0.42, 1.8, 0.67), 0.3, h=0.035, depth=0.035)
    # charging ram: a bent steel plough bar across the front
    body.box((0, 1.0, 0.78), (1.7, 0.18, 0.12), 'midsteel', bev=0.03, seg=1, rot=(0.2, 0, 0))
    body.box((0.6, 1.0, 0.72), (0.12, 0.14, 0.16), 'gunmetal', bev=0.0, sym=True, hull=False)
    body.box((0, 1.0, 0.845), (1.6, 0.05, 0.012), 'amber', bev=0.0, hull=False, wear=False, rot=(0.2, 0, 0))
    # hip housings and undercarriage
    body.box((0, 0.9, 0), (1.3, 0.14, 0.9), 'gunmetal', bev=0.02)
    for (x, z) in ((-0.6, -0.42), (0.6, -0.42), (-0.6, 0.42), (0.6, 0.42)):
        body.cyl((x, 0.88, z), 0.14, 0.14, 'gunmetal', n=6, bev=0.0)
    body.bolt((0.81, 1.85, 0.0), (1, 0, 0), 0.022)
    body.bolt((-0.81, 1.85, 0.0), (-1, 0, 0), 0.022)
    body.rivet_line((-0.6, 1.92, 0.665), (0.6, 1.92, 0.665), (0, 0, 1), 4, r=0.014)
    antenna(body, (-0.58, 2.2, -0.45), (-0.64, 2.5, -0.55), r=0.012, light=0.035)

    lid = A.part('Lid', 'lid')
    # two flip lids hinged at the back, following the slanted top (pivot on the rear hinge)
    for x in (-0.39, 0.39):
        lid.prism((x, 0, 0), [(0.0, 0.0), (1.3, -0.22), (1.3, -0.16), (0.0, 0.07)], 0.76, 'dump',
                  axis='x', bev=0.02)
        lid.box((x, 0.03, 0.7), (0.6, 0.03, 0.4), 'dump_edge', bev=0.01, hull=False, rot=(0.17, 0, 0))
    lid.cyl((0, 0.0, 0.0), 0.04, 1.6, 'gunmetal', n=6, axis='x', bev=0.0)
    lid.box((0, -0.18, 1.3), (1.2, 0.05, 0.05), 'gunmetal', bev=0.01, hull=False)

    stack = A.part('Stack', 'stack')
    stack.cyl((0, 0.15, 0), 0.09, 0.3, 'gunmetal', n=8, bev=0.0)
    stack.tube([(0, 0.28, 0), (0, 0.36, -0.02), (0, 0.4, -0.1)], 0.08, 'gunmetal', n=8, caps=True)
    stack.cyl((0, 0.06, 0), 0.105, 0.06, 'gunmetal', n=8, bev=0.0, hull=False)
    stack.box((0, 0.45, -0.12), (0.2, 0.02, 0.18), 'midsteel', bev=0.0, rot=(-0.5, 0, 0))
    stack.cyl((0, 0.28, 0), 0.085, 0.04, 'amber', n=8, bev=0.0, hull=False, wear=False, caps=False)

    leg = A.part('Leg', 'leg')
    # hydraulic piston: housing, sleeve, chrome rod, foot pad, hose
    leg.cyl((0, -0.13, 0), 0.16, 0.26, 'gunmetal', n=8, bev=0.015)
    leg.cyl((0, -0.42, 0), 0.12, 0.34, 'dump_dark', n=8, bev=0.0)
    leg.cyl((0, -0.68, 0), 0.07, 0.26, 'chrome', n=6, bev=0.0)
    leg.box((0, -0.85, 0.04), (0.4, 0.1, 0.46), 'gunmetal', bev=0.025, seg=1)
    leg.box((0, -0.81, 0.21), (0.3, 0.02, 0.03), 'amber', bev=0.0, hull=False, wear=False)
    leg.tube([(0.1, -0.08, 0), (0.15, -0.3, 0.02), (0.1, -0.55, 0.0)], 0.018, 'rubber', n=4, hull=False)

    body_n = A.place(body)
    lid_n = A.place(lid, (0, 2.18, -0.6))
    stacks = [A.place(stack, (0.5, 2.1, -0.42), (-0.3, 0, -0.22), index=0),
              A.place(stack, (0.12, 2.14, -0.5), (-0.7, 0.6, 0.35), index=1)]
    legs = [A.place(leg, (x, 0.9, z), index=i)
            for i, (x, z) in enumerate(((-0.6, -0.42), (0.6, -0.42), (-0.6, 0.42), (0.6, 0.42)))]
    A.attach(lid_n, body_n)
    for n in stacks:
        A.attach(n, body_n)
    for n in legs:
        A.attach(n, body_n, 'translate')
    A.socket('CORE', (0, 1.32, 0.66))
    A.socket('GUN', (0, 1.3, 0.8))
    A.socket('LAMP', (-0.64, 2.52, -0.55))

    def stacks_pose(t, amp):
        return {n.name: ((0, 0, 0), (amp * osc(t, 0.3, i * 0.3), 0, amp * 0.7 * osc(t, 0.4, i * 0.2)))
                for i, n in enumerate(stacks)}

    def idle(t):
        p = stacks_pose(t, 0.04)
        p[body_n.name] = ((0, -0.015 * (0.5 + 0.5 * osc(t, 2.0)), 0), (0.01 * osc(t, 2.0), 0, 0))
        p[lid_n.name] = ((0, 0, 0), (-0.04 * max(0, osc(t, 1.0)), 0, 0))
        for i, n in enumerate(legs):
            p[n.name] = ((0, -0.015 * (0.5 + 0.5 * osc(t, 2.0)), 0), (0, 0, 0))
        return p

    def walk(t):
        p = stacks_pose(t, 0.08)
        p[body_n.name] = ((0, -0.05 * abs(osc(t, 1.0)), 0), (0.03, 0.04 * osc(t, 1.0), 0.05 * osc(t, 1.0)))
        p[lid_n.name] = ((0, 0, 0), (-0.12 * max(0.0, osc(t, 0.5)), 0, 0))
        for i, n in enumerate(legs):
            ph = 0.5 * ((i + (i // 2)) % 2)
            s = osc(t, 1.0, ph)
            lift = max(0.0, osc(t, 1.0, ph + 0.25))
            p[n.name] = ((0, 0.08 * lift, 0), (0.45 * s, 0, 0))
        return p

    def windup(t):
        c = win(t, 0.0, 0.75)
        rumble = 0.012 * osc(t, 0.05) * win(t, 0.3, 0.9)
        p = stacks_pose(t, 0.12 * c + 0.03)
        dr = (-0.22 * c, 0, 0)
        p[body_n.name] = (addv(about((0, 0.9, -0.42), dr), (rumble, -0.1 * c, -0.06 * c)), dr)
        p[lid_n.name] = ((0, 0, 0), (-0.55 * c, 0, 0))
        for i, n in enumerate(legs):
            back = i < 2
            p[n.name] = ((0, 0.0, 0), ((-0.12 if back else 0.32) * c, 0, (0.12 if i % 2 else -0.12) * c))
        return p

    def attack(t):
        k = win(t, 0.0, 0.12)
        rec = win(t, 0.25, 0.7)
        s = k * (1 - rec)
        p = stacks_pose(t, 0.05)
        dr = (-0.22 * (1 - k) + 0.3 * s, 0, 0)
        p[body_n.name] = (addv(about((0, 0.9, 0.42), dr), (0, -0.1 * (1 - k) - 0.06 * s, 0.16 * s)), dr)
        p[lid_n.name] = ((0, 0, 0), (-0.55 * (1 - k) + 0.12 * bump(t, 0.1, 0.16, 0.4), 0, 0))
        for i, n in enumerate(legs):
            p[n.name] = ((0, 0, 0), (0.25 * s * (1 if i >= 2 else -1), 0, 0))
        return p

    def hit(t):
        k = bump(t, 0.0, 0.08, 0.35)
        p = {body_n.name: ((0, 0, -0.06 * k), (-0.12 * k, 0, 0.06 * k)), lid_n.name: ((0, 0, 0), (-0.5 * k, 0, 0))}
        return p

    def death(t):
        d = win(t, 0.0, 0.55)
        p = {body_n.name: ((0, -0.6 * d, 0.0), (0.12 * d, 0, 0.4 * d)), lid_n.name: ((0, 0, 0), (-1.3 * d, 0, 0))}
        for i, n in enumerate(legs):
            p[n.name] = ((0, -0.55 * d, 0), ((0.9 if i >= 2 else -0.9) * d, 0, (0.5 if i % 2 else -0.5) * d))
        for i, n in enumerate(stacks):
            p[n.name] = ((0, -0.6 * d, 0), (0.6 * d, 0, (0.5 if i else -0.5) * d))
        return p
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 1.0, walk, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 0.7, attack)
    A.action('Hit', 0.35, hit)
    A.action('Death', 0.6, death)


# ------------------------------------------------------------------ bin hive
def hive(fam):
    A = fam.asset('BOT_HIVE', budget=2400)
    body = A.part('Body', 'body')
    prof = [(0, 0.0), (0.42, 0.0), (0.46, 0.05), (0.47, 0.2), (0.49, 0.22), (0.47, 0.24), (0.5, 0.7),
            (0.52, 0.72), (0.5, 0.74), (0.53, 1.2), (0.57, 1.23), (0.57, 1.28), (0.5, 1.28), (0.47, 1.22),
            (0, 1.2)]
    cols = ['lid_dark', 'lid', 'lid', 'lid_edge', 'lid_dark', 'lid', 'lid_edge', 'lid_dark', 'lid',
            'gunmetal', 'gunmetal_edge', 'gunmetal', 'lid_dark', 'ink']

    def fc(k, a):
        u = (a % TAU) / TAU
        if k in (2, 5, 8) and int(u * 24) % 2 == 0:
            return 'lid_dark'   # corrugated ribs
        if k == 5 and 0.3 < u < 0.42:
            return 'rust'
        return None
    body.lathe((0, 0, 0), prof, None, n=12, cols=cols, face_col=fc, phase=0.13, jitter=0.006, seed=19,
               dent=(2.4, 0.5, 0.04, 0.14))
    for s in (-1, 1):
        body.box((0.53 * s, 0.95, 0), (0.06, 0.06, 0.26), 'gunmetal', bev=0.012)
        body.box((0.505 * s, 0.95, 0.11), (0.05, 0.1, 0.04), 'gunmetal', bev=0.008, hull=False)
        body.box((0.505 * s, 0.95, -0.11), (0.05, 0.1, 0.04), 'gunmetal', bev=0.008, hull=False)
    sensor_bar(body, (0, 0.46, 0.49), 0.26, h=0.03)
    # spawn chute flap at the base, rivets, the hot core inside
    body.box((0, 0.16, 0.47), (0.36, 0.26, 0.04), 'gunmetal', bev=0.012, hull=False)
    body.box((0, 0.16, 0.49), (0.28, 0.18, 0.012), 'ink', bev=0.0, hull=False, wear=False)
    for a in (0.3, 1.2, 2.2, 3.1, 4.0, 5.0):
        body.rivet((0.505 * math.cos(a), 0.72, -0.505 * math.sin(a)), (math.cos(a), 0, -math.sin(a)), 0.013)
    body.sphere((0, 1.22, 0), (0.3, 0.12, 0.3), 'amber', u=10, v=4, hull=False)
    antenna(body, (0.3, 1.26, -0.35), (0.38, 1.58, -0.44), r=0.01)

    lid = A.part('Lid', 'lid')
    lid.lathe((0, 0, 0.56), [(0, 0.1), (0.36, 0.08), (0.56, 0.03), (0.6, 0.0), (0.58, -0.03), (0, -0.01)], None,
              n=12, cols=['lid', 'lid', 'lid_edge', 'lid_dark', 'lid_dark'], phase=0.13)
    lid.box((0, 0.14, 0.56), (0.24, 0.04, 0.06), 'gunmetal', bev=0.01)
    lid.box((0.1, 0.11, 0.56), (0.03, 0.05, 0.05), 'gunmetal', bev=0.0, hull=False, sym=True)
    lid.cyl((0, 0.0, 0.0), 0.03, 0.2, 'gunmetal', n=6, axis='x', bev=0.0)

    stack = A.part('Stack', 'stack')
    # overflowing trash: a tin can, a bottle, a crumpled bag, a jar, a box flap
    stack.lathe((-0.2, 0, 0.08), [(0, 0), (0.12, 0), (0.13, 0.03), (0.13, 0.26), (0.11, 0.29), (0, 0.29)], None,
                n=8, cols=['tin', 'tin', 'tin', 'tin_edge', 'tin'], rot=(0.3, 0, 0.5))
    stack.lathe((0.18, 0, -0.1), [(0, 0), (0.09, 0), (0.1, 0.12), (0.06, 0.24), (0.04, 0.36), (0.045, 0.4), (0, 0.4)],
                None, n=8, cols=['olive', 'olive', 'olive_hi', 'olive', 'gunmetal', 'gunmetal'], rot=(-0.2, 0, -0.6))
    stack.sphere((0.04, 0.12, 0.2), (0.2, 0.14, 0.17), 'purple', u=7, v=5, jitter=0.18, seed=4)
    stack.lathe((0.08, 0, -0.24), [(0, 0), (0.1, 0), (0.105, 0.03), (0.105, 0.15), (0.08, 0.17), (0, 0.17)], None,
                n=8, cols=['tangerine', 'tangerine', 'tangerine', 'cream', 'cream'], rot=(0.5, 0.0, 0.2))
    stack.box((-0.12, 0.15, -0.2), (0.24, 0.02, 0.18), 'wood', bev=0.004, rot=(0.5, 0.3, -0.7))
    stack.box((0.0, 0.03, 0.0), (0.6, 0.06, 0.6), 'gunmetal', bev=0.01, hull=False)
    body_n = A.place(body)
    lid_n = A.place(lid, (0, 1.28, -0.56), (-0.35, 0, 0))
    st_n = A.place(stack, (0, 1.2, 0.0))
    A.attach(lid_n, body_n)
    A.attach(st_n, body_n)
    A.socket('CORE', (0, 1.0, 0.5))
    A.socket('GUN', (0, 0.16, 0.55))
    A.socket('LAMP', (0.38, 1.6, -0.44))

    def idle(t):
        return {lid_n.name: ((0, 0, 0), (0.06 * max(0.0, osc(t, 1.0)) + 0.02 * osc(t, 0.25), 0, 0)),
                st_n.name: ((0, 0.01 * osc(t, 2.0), 0), (0.02 * osc(t, 2.0), 0, 0.02 * osc(t, 2.0, 0.3))),
                body_n.name: ((0, 0, 0), (0.008 * osc(t, 1.0), 0, 0.008 * osc(t, 1.0, 0.3)))}

    def windup(t):
        c = win(t, 0.0, 0.5)
        o = win(t, 0.55, 0.8)
        return {lid_n.name: ((0, 0, 0), (0.12 * c * osc(t, 0.08) - 1.5 * o, 0, 0)),
                st_n.name: ((0, 0.1 * c + 0.15 * o, 0), (0.1 * osc(t, 0.1) * c, 0, 0.1 * osc(t, 0.12) * c)),
                body_n.name: ((0.01 * osc(t, 0.05) * c, -0.02 * c, 0), (0, 0, 0))}

    def attack(t):
        k = 1.0 - win(t, 0.4, 0.9)
        return {lid_n.name: ((0, 0, 0), (-1.5 * k, 0, 0)),
                st_n.name: ((0, 0.25 * k, 0), (0.25 * bump(t, 0.0, 0.1, 0.4), 0, 0)),
                body_n.name: ((0, 0.03 * bump(t, 0.0, 0.06, 0.3), 0), (0, 0, 0))}

    def hit(t):
        k = bump(t, 0.0, 0.06, 0.3)
        return {lid_n.name: ((0, 0, 0), (-0.5 * k, 0, 0)), body_n.name: ((0, 0, 0), (-0.06 * k, 0, 0.06 * k))}

    def death(t):
        d = win(t, 0.0, 0.5)
        return {lid_n.name: ((0, -0.3 * d, 0), (-2.2 * d, 0, 0.4 * d)),
                st_n.name: ((0.1 * d, -0.15 * d, 0.2 * d), (0.6 * d, 0, 0.3 * d)),
                body_n.name: ((0, 0, 0), (0.1 * d, 0, 0.15 * d))}
    A.action('Idle', 2.0, idle, loop=True)
    A.action('Walk', 2.0, idle, loop=True)
    A.action('Windup', 1.0, windup)
    A.action('Attack', 1.0, attack)
    A.action('Hit', 0.3, hit)
    A.action('Death', 0.6, death)


BOTS = [crawler, gunner, bomber, tosser, shieldbot, drone, bruiser, hive]


def build(only=None):
    fam = Family('bots', 'fps-bots.glb', hull=0.015, bev=0.012, ao_dist=0.22)
    fam.frame_step = 2   # 15 fps keys; the game samples and interpolates
    for fn in BOTS:
        if only and fn.__name__ not in only:
            continue
        fn(fam)
    return fam
