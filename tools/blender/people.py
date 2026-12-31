# Models spectators, pit crew and marshals in Blender: ten poses, each in a detailed and a simple version.
# Run from the repository folder: python3 tools/blender/people.py    Then: node tools/blender/pack-stand.mjs people.glb lib/people.js
# x is left to right, y goes back (they face -y), z is up. Nothing here has a final colour: each corner stores
# (which part of the body / 8, open sky, how much it moves), and the game picks clothes, skin and hair per person.
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
from grandstand import Part, finish
SHIRT, SKIN, LEGS, HAIR, SHOE, METAL, FLAG = range(7)

class Body(Part):
    def ring(s, c, u, v, part, move, n):                             # one loop of points around centre c
        vs = [s.bm.verts.new(Vector(c) + Vector(u) * math.cos(a) + Vector(v) * math.sin(a)) for a in [math.tau * (k + .5) / n for k in range(n)]]
        for q in vs: q[s.col] = (part / 8, 0, move, 1)
        return vs
    def skin(s, rings, cap=(True, True)):
        for a, b in zip(rings, rings[1:]):
            for k in range(len(a)): s.bm.faces.new((a[k], a[(k + 1) % len(a)], b[(k + 1) % len(a)], b[k]))
        if cap[0]: s.bm.faces.new(rings[0][::-1])
        if cap[1]: s.bm.faces.new(rings[-1])
    def loft(s, rows, part, n, move=0):                              # rows = (x, y, z, half width, half depth), stacked upwards
        s.skin([s.ring((x, y, z), (w, 0, 0), (0, d, 0), part, move, n) for x, y, z, w, d in rows])
    def limb(s, pts, part, n):                                       # pts = (point, radius, move)
        rings = []
        for i, (p, r, m) in enumerate(pts):
            d = (Vector(pts[min(i + 1, len(pts) - 1)][0]) - Vector(pts[max(i - 1, 0)][0])).normalized(); u = d.cross(Vector((0, 1, 0)) if abs(d.y) < .8 else Vector((0, 0, 1))).normalized(); rings.append(s.ring(p, u * r, d.cross(u) * r, part, m, n))
        s.skin(rings)
    def slab(s, c, h, part, move=0):
        n = len(s.bm.verts); s.box(c[0] - h[0], c[0] + h[0], c[1] - h[1], c[1] + h[1], c[2] - h[2], c[2] + h[2], (part / 8, 0, move))

def mid(a, b, t=.5): return tuple(p + (q - p) * t for p, q in zip(a, b))

def human(pose, hi):
    b = Body(); crew = pose in ('crew', 'gun', 'tyre'); sitting = pose.startswith('sit'); squat = pose == 'gun'; n, m = (10, 7) if hi else (5, 3)
    hz = .47 if sitting else .5 if squat else .9; lean = -.16 if squat else -.04 if pose in ('clap', 'photo') else .03 if sitting else 0            # hips, and how far the chest leans forward
    at = lambda z, y=0: (0, lean * (z / .6) + y, hz + z)             # a point up the spine
    T = [(-.05, .155, .105), (.06, .16, .112), (.14, .142, .1), (.30, .17, .115), (.44, .19, .108), (.52, .15, .085), (.565, .065, .06)] if hi else [(-.05, .155, .105), (.16, .145, .1), (.44, .195, .11), (.56, .08, .065)]
    b.loft([(*at(z), w, d) for z, w, d in T], SHIRT, n)
    h = at(.56, -.012); H = [(.0, .05, .052), (.06, .052, .06), (.085, .062, .08), (.14, .075, .095), (.2, .077, .097), (.25, .066, .082), (.285, .03, .04)] if hi else [(.0, .05, .052), (.09, .065, .08), (.2, .077, .095), (.28, .035, .045)]
    b.loft([(0, h[1] - (.012 if z > .07 else 0), h[2] + z, w, d) for z, w, d in H], SKIN, n if hi else 5)
    if hi: b.limb([((0, h[1] - .098, h[2] + .185), .009, 0), ((0, h[1] - .118, h[2] + .14), .016, 0), ((0, h[1] - .1, h[2] + .13), .012, 0)], SKIN, 4)      # nose
    if crew: b.loft([(0, h[1] - .01, h[2] + z, w, d) for z, w, d in ([(.1, .09, .105), (.17, .102, .122), (.24, .096, .115), (.29, .066, .08), (.315, .03, .035)] if hi else [(.12, .095, .112), (.23, .1, .118), (.31, .045, .05)])], HAIR, n)                            # helmet
    else: b.loft([(0, h[1] + y, h[2] + z, w, d) for z, y, w, d in ([(.09, .045, .062, .05), (.15, .028, .08, .078), (.21, .006, .084, .1), (.265, .0, .074, .09), (.305, .002, .036, .045)] if hi else [(.12, .035, .078, .07), (.22, .004, .085, .1), (.3, .002, .04, .05)])], HAIR, n)
    if hi:
        for e in (-1, 1):
            if crew: b.slab((e * .1, h[1] - .01, h[2] + .15), (.018, .035, .04), SHOE)
    # legs
    for e in (-1, 1):
        hip = (e * .085, 0, hz + .0)
        if sitting: knee, foot = (e * .11, -.42, .5), (e * .12, -.40 - .04 * e, .07)
        elif squat: knee, foot = ((e * .15, -.36, .5), (e * .15, -.27, .07)) if e > 0 else ((e * .13, -.22, .09), (e * .13, .2, .08))
        else: spread = .13 if pose in ('cheer', 'flag', 'tyre') else .1; knee, foot = (e * spread, -.03 if e > 0 else .01, .49), (e * (spread + .015), .03 if e > 0 else .06, .07)
        r = (.085, .078, .058, .05, .042) if hi else (.085, .055, .042); P = [hip, mid(hip, knee), knee, mid(knee, foot), foot] if hi else [hip, knee, foot]
        b.limb([(p, q, 0) for p, q in zip(P, r)], LEGS, m)
        if hi: b.limb([((foot[0], foot[1] + .055, .045), .038, 0), ((foot[0], foot[1] - .05, .045), .044, 0), ((foot[0], foot[1] - .16, .035), .034, 0)], SHOE, 6)
        else: b.slab((foot[0], foot[1] - .06, .04), (.045, .12, .04), SHOE)
    # arms: shoulder, elbow, hand for each pose. e = -1 left, 1 right
    A = dict(stand=lambda e: ((.27, .02, .2), (.24, -.07, -.03)), crew=lambda e: ((.29, .0, .2), (.12 if e > 0 else .16, -.17, .16)), cheer=lambda e: ((.33, -.04, .62), (.27 + .05 * e, -.07, .92)), clap=lambda e: ((.25, -.12, .2), (.055, -.32, .33)),
             photo=lambda e: ((.25, -.17, .34), (.05, -.34, .6)), flag=lambda e: ((.27, -.02, .22), (.2, -.12, .02)) if e < 0 else ((.36, -.08, .52), (.34, -.2, .8)), sit=lambda e: ((.24, -.05, .18), (.13, -.27, .1)), sitcheer=lambda e: ((.31, -.05, .6), (.25, -.08, .9)),
             gun=lambda e: ((.24, -.24, .2), (.07, -.44, .16)), tyre=lambda e: ((.29, -.1, .2), (.25, -.36, .22)))[pose]
    for e in (-1, 1):
        el, ha = A(e); s = at(.47); S = (e * .185, s[1], s[2]); E = (e * el[0], el[1] + lean, hz + el[2]); W = (e * ha[0], ha[1] + lean, hz + ha[2])
        if crew or pose == 'flag': sleeve, fore = SHIRT, SHIRT
        else: sleeve, fore = SHIRT, SKIN
        if hi: b.limb([(S, .058, 0), (mid(S, E, .55), .05, .2), (E, .043, .4)], sleeve, m); b.limb([(E, .04, .4), (mid(E, W), .036, .7), (W, .027, 1)], fore, m); d = Vector(W) - Vector(E); k = Vector(W) + d.normalized() * .1; b.limb([(W, .028, 1), (tuple(mid(W, tuple(k))), .042, 1), (tuple(k), .02, 1)], SHOE if crew else SKIN, 6)
        else: b.limb([(S, .056, 0), (E, .045, .4)], sleeve, m); b.limb([(E, .042, .4), (W, .036, 1)], fore, m)
        hand = Vector(W)
    y = hand.y; z = hand.z
    if pose == 'photo': b.slab((0, y - .1, z + .05), (.04 if hi else .045, .006, .08), SHOE, 1)
    if pose == 'gun':                                                # wheel gun with its air line
        b.limb([((0, y - .02, z), .05, 0), ((0, y - .2, z + .01), .055, 0), ((0, y - .32, z + .01), .03, 0)], METAL, 8 if hi else 4); b.limb([((0, y - .08, z), .03, 0), ((0, y - .06, z - .16), .028, 0)], SHOE, 6 if hi else 4)
        if hi: b.limb([((0, y - .06, z - .15), .012, 0), ((.1, y + .1, .1), .012, 0), ((.3, y + .7, .02), .012, 0)], SHOE, 4)
    if pose == 'tyre':
        c = (0, y - .03, z); q = 14 if hi else 8; b.skin([b.ring((c[0], c[1] + d, c[2]), (r, 0, 0), (0, 0, r), SHOE, 0, q) for r, d in ((.2, .1), (.31, .12), (.335, .07), (.335, -.09), (.31, -.14), (.2, -.12))]); b.skin([b.ring((c[0], c[1] + d, c[2]), (r, 0, 0), (0, 0, r), METAL, 0, q) for r, d in ((.19, -.121), (.03, -.135))], (False, True))
    if pose == 'flag':
        base = hand + Vector((.0, 0, .02)); top = base + Vector((.12, -.12, .62)); b.limb([(tuple(base - Vector((.02, -.02, .12))), .013, 1), (tuple(top), .012, 1)], METAL, 4); g = 6 if hi else 3; vs = []
        for i in range(g + 1):                                       # cloth: loose edge moves most
            row = [b.bm.verts.new(top + Vector((.72 * i / g, -.05 * math.sin(i * 1.5), -.02 - q * .25 - .05 * i / g))) for q in (0, 1, 2)]
            for v in row: v[b.col] = (FLAG / 8, 0, 1 + 0 * i, 1)
            vs.append(row)
        for a, c in zip(vs, vs[1:]):
            for q in (0, 1): b.bm.faces.new((a[q], a[q + 1], c[q + 1], c[q]))
    return b
POSES = ('stand', 'cheer', 'clap', 'photo', 'sit', 'sitcheer', 'crew', 'gun', 'tyre', 'flag')
finish({f'{p}_{l}': {'': human(p, l == 'hi')} for p in POSES for l in ('hi', 'lo')}, 1.4, 'people.glb', sys.argv[1] if len(sys.argv) > 1 else None, mix=lambda c, sky: (c[0], .3 + .7 * sky, c[2], 1), smooth=True)
