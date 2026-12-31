# Models one 11 m bay of pit building in Blender: two garages, a glass-fronted floor above, a roof terrace, and a timing stand on the pit wall.
# Run from the repository folder: python3 tools/blender/pits.py    Then: node tools/blender/pack-stand.mjs pits.glb lib/pits.js
# x runs along the front, y goes back from the road, z is up. The front of the garages is at y = 0.
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from grandstand import Part, finish, CONCRETE, DARK, STEEL, WHITE, YELLOW, PANEL
L = 11.0; X = L / 2; FLOOR = (.3, .31, .32); PALE = (.6, .61, .62); BLACK = (.02, .02, .022); RED = (.5, .03, .02)

def tyre(p, x, y, z, hi, flat=True):                                 # a racing tyre lying on its side, or standing up
    n = 14 if hi else 7; prof = [(.19, 0), (.31, 0), (.335, .05), (.335, .23), (.31, .28), (.19, .28)]
    at = lambda k, r, h: (x + r * math.cos(k * math.tau / n), y + r * math.sin(k * math.tau / n), z + h) if flat else (x + h - .14, y + r * math.cos(k * math.tau / n), z + .335 + r * math.sin(k * math.tau / n))
    p.sheet([[at(k, r, h) for r, h in prof] for k in range(n + 1)], BLACK); p.sheet([[at(k, r, .25) for r in (.02, .19)] for k in range(n + 1)], PALE)

def build(hi):
    body, tint, glass, glow = Part(), Part(), Part(), Part(); b = .02 if hi else 0; cuts = 5 if hi else 1; tube = 6 if hi else 3
    body.box(-X, X, -5.2, 0, -2.5, .1, FLOOR, cuts=cuts); body.box(-X, X, 0, 11.6, -2.5, .1, PALE, cuts=cuts)     # working lane and garage floor
    for g in (-2.72, 2.72):                                          # painted stopping boxes
        for x in (g - 1.45, g + 1.45): tint.box(x - .06, x + .06, -3.7, -.7, .1, .108, (1, 1, 1))
        tint.box(g - 1.45, g + 1.45, -.76, -.64, .1, .108, (1, 1, 1)); body.box(g - .06, g + .06, -3.7, -3.0, .1, .108, YELLOW)
    body.box(-X, X, -4.12, -4.0, .1, .106, WHITE)
    # garages
    for x0, x1 in ((-X, -5.1), (-.34, .34), (5.1, X)): body.box(x0, x1, 0, .5, .1, 3.5, WHITE, b); body.box(x0 + .02 if x0 > -X else x0, x1 - .02 if x1 < X else x1, .5, 8, .1, 3.5, PALE, lit=.5)
    body.box(-X, X, 0, .5, 3.5, 4.5, WHITE, b, 0); body.box(-X, X, 8, 8.2, .1, 4, PALE, cuts=cuts, lit=.55); body.box(-X, X, .5, 8.2, 3.62, 3.8, PALE, cuts=cuts, lit=.5)
    for g in (-2.72, 2.72):
        tint.box(g - 2.36, g + 2.36, 7.9, 8, .1, 1.5, (1, 1, 1), lit=.6); tint.box(g - 2.36, g + 2.36, 7.9, 8, 2.95, 3.3, (1, 1, 1), lit=.6); body.box(g - 2.38, g + 2.38, .08, .42, 3.12, 3.5, STEEL, b)          # shutter box
        for x in (g - 1.1, g + 1.1): glow.box(x - .1, x + .1, 1, 7, 3.52, 3.58, (1, 1, 1), lit=1)
        for e in (-1, 1): body.box(g + e * 2.28 - .06, g + e * 2.28 + .06, .1, .3, .1, 3.2, STEEL)
        e = -1 if g < 0 else 1                                       # benches, tool chests, tyres
        a, c = sorted((g + e * 2.3, g + e * 1.6)); body.box(a, c, 2.2, 6.6, .1, .95, DARK, b, lit=.4); body.box(a, c, 2.15, 6.65, .95, 1.02, PALE, lit=.4); tint.box(a, c, 4.6, 5.8, 1.02, 1.7, (1, 1, 1), b, lit=.4)
        if hi:
            for k in range(4): body.box(g + e * 1.57 - .02, g + e * 1.6, 2.3 + k * 1.08, 3.25 + k * 1.08, .2, .85, STEEL, lit=.4)
            body.box(g - e * 1.9 - .3, g - e * 1.9 + .3, 4.2, 5, .2, 1.05, RED, .03, lit=.4)
            for q in (.35, .55, .75): body.box(g - e * 1.9 + e * .3 - .01, g - e * 1.9 + e * .3 + .02, 4.25, 4.95, q, q + .03, PALE, lit=.4)
            body.tube([(g - .9, 5.4, 3.5), (g - .9, 5.4, 2.4), (g - .7, 4.8, 2.2)], .03, DARK, 5)                 # air line
        for k in range(3 if hi else 1):
            for q in range(4 if hi else 3): tyre(body, g - e * 1.85, 6 + k * .75, .1 + q * .29, hi)
        for q in range(4 if hi else 2): tyre(body, g + e * 1.95 - .0, .75 + q * .0, .1 + q * .29, hi)
    tint.box(-X, X, -.09, 0, 3.62, 4.38, (1, 1, 1), cuts=cuts)       # team colour band
    # first floor: glass front, balcony
    body.box(-X, X, -1.7, .6, 4.5, 4.72, WHITE, b); body.box(-X, X, -1.74, -1.68, 4.42, 4.76, STEEL); body.box(-X, X, .5, 11.6, 4.0, 4.72, WHITE)
    glass.box(-X, X, .6, .68, 4.72, 7.5, (.09, .13, .16), cuts=cuts); n = 6 if hi else 3
    for k in range(n + 1): x = -X + k * L / n; body.box(max(-X, x - .05), min(X, x + .05), .5, .62, 4.72, 7.5, STEEL)
    body.box(-X, X, .5, .62, 6.8, 6.88, STEEL); body.box(-X, X, .68, 11.6, 4.72, 7.5, WHITE); body.box(-X, X, -1.9, 12, 7.5, 7.85, WHITE, b)
    tint.box(-X, X, -1.98, -1.9, 7.52, 7.83, (1, 1, 1))
    glass.box(-X + .05, X - .05, -1.62, -1.58, 4.85, 5.65, (.2, .27, .3)); body.tube([(-X, -1.6, 5.75), (X, -1.6, 5.75)], .035, STEEL, tube)
    for x in ((-4.4, -2.2, 0, 2.2, 4.4) if hi else (-3.6, 0, 3.6)): body.tube([(x, -1.6, 4.72), (x, -1.6, 5.75)], .03, STEEL, 5 if hi else 3)
    for x in (-X + .25, X - .25): body.tube([(x, -1.62, 4.7), (x, -1.62, 7.5)], .08, STEEL, tube)
    # roof terrace
    for z in ((8.3, 8.75) if hi else (8.75,)): body.tube([(-X, -1.6, z), (X, -1.6, z)], .028, STEEL, tube)
    for x in ((-4.4, -2.2, 0, 2.2, 4.4) if hi else (-3.6, 0, 3.6)): body.tube([(x, -1.6, 7.85), (x, -1.6, 8.75)], .026, STEEL, 5 if hi else 3)
    body.box(-2.2, .4, 7, 9.4, 7.85, 9.3, PALE, b); body.box(2.2, 3.8, 6.4, 8, 7.85, 9, STEEL, b)
    if hi:
        for q in range(6): body.box(2.16, 2.2, 6.5, 7.9, 8 + q * .15, 8.07 + q * .15, DARK)
    # back wall: doors, windows
    glass.box(-4.6, 4.6, 11.6, 11.64, 5.4, 6.6, (.07, .09, .11)); body.box(-X, X, 11.6, 11.68, 4.3, 4.5, STEEL); body.box(-1, 1, 11.6, 11.66, .1, 2.5, DARK); body.box(-X, X, 8.2, 11.6, .1, 4, WHITE)
    # pit wall and timing stand
    body.box(-X, X, -5.4, -5.12, -2.5, 1.05, PALE, 0, cuts, lit=1); tint.box(-X, X, -5.12, -5.1, .55, .9, (1, 1, 1), cuts=cuts); tint.box(-X, X, -5.43, -5.4, .55, .9, (1, 1, 1), cuts=cuts)
    for x in (-1.75, 1.75): body.tube([(x, -4.55, .1), (x, -4.55, 2.75), (x, -4.9, 3.0)], .05, STEEL, tube); body.tube([(x, -5.25, 1.05), (x, -5.25, 2.85)], .045, STEEL, tube)
    tint.box(-2.1, 2.1, -5.95, -4.0, 2.98, 3.1, (1, 1, 1), b); body.box(-1.9, 1.9, -5.3, -4.72, 1.42, 1.5, PALE, b)
    for x in (-1.3, -.43, .43, 1.3): body.box(x - .38, x + .38, -5.2, -5.12, 1.62, 2.12, DARK, b); glow.box(x - .34, x + .34, -5.118, -5.112, 1.66, 2.08, (.05, .2, .28), lit=1)
    if hi:
        for x in (-1.2, 0, 1.2): body.tube([(x, -4.35, .1), (x, -4.35, .95)], .035, STEEL, 5); body.box(x - .2, x + .2, -4.55, -4.15, .95, 1.03, DARK, .02); body.box(x - .2, x + .2, -4.17, -4.12, 1.03, 1.4, DARK)
        for x in (-4.3, -3.7, 4.0): tyre(body, x, -.35 - .0, .1, hi); tyre(body, x, -.35, .39, hi)
    return dict(body=body, tint=tint, glass=glass, glow=glow)
finish({'pit_hi': build(True), 'pit_lo': build(False)}, L, 'pits.glb', sys.argv[1] if len(sys.argv) > 1 else None)
