# Extra bodywork made in Blender for the car shapes in js/shapes.js. Same axes as the game's car: x across, y up, z forwards, metres.
# Run from the repository folder: python3 tools/blender/carparts.py    Then: node tools/blender/pack-stand.mjs carparts.glb lib/car-parts.js
# Object names are shape_material. Colours come from the game; only the soft shading is stored.
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector
from grandstand import Part, finish
W = (1, 1, 1)
B = lambda x, y, z: (x, -z, y)                                       # game axes to Blender axes

class Bits(Part):
    def block(s, pts, bevel=.008):                                   # a box from 8 corners: 4 at the back then 4 at the front, each anticlockwise
        vs = [s.bm.verts.new(B(*p)) for p in pts]; fs = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]; faces = [s.bm.faces.new([vs[i] for i in f]) for f in fs]; s.paint(vs, W)
        if bevel:
            r = bmesh.ops.bevel(s.bm, geom=list({e for f in faces for e in f.edges}), offset=bevel, segments=2, affect='EDGES'); s.paint([v for v in s.bm.verts if v[s.col][0] == 0], W)
    def sheet_solid(s, rows, thick, normal):                         # a curved sheet with thickness. rows of points, all the same length
        n = Vector(B(*normal)) * thick; a = [[s.bm.verts.new(B(*p)) for p in r] for r in rows]; b = [[s.bm.verts.new(Vector(B(*p)) + n) for p in r] for r in rows]; h, w = len(rows), len(rows[0])
        for i in range(h - 1):
            for k in range(w - 1): s.bm.faces.new((a[i][k], a[i][k + 1], a[i + 1][k + 1], a[i + 1][k])); s.bm.faces.new((b[i][k], b[i + 1][k], b[i + 1][k + 1], b[i][k + 1]))
        edge = [(0, k) for k in range(w)] + [(i, w - 1) for i in range(1, h)] + [(h - 1, k) for k in range(w - 2, -1, -1)] + [(i, 0) for i in range(h - 2, 0, -1)]
        for (i, k), (j, m) in zip(edge, edge[1:] + edge[:1]): s.bm.faces.new((a[i][k], b[i][k], b[j][m], a[j][m]))
        s.paint([v for r in a + b for v in r], W)
    def pipe(s, pts, r, n=12): s.tube([B(*p) for p in pts], r, W, n)
    def drum(s, x, y, z, r, d, n=20):                                # a disc facing forwards
        s.tube([B(x, y, z), B(x, y, z + d)], r, W, n); c = [s.bm.verts.new(B(x + r * math.cos(a), y + r * math.sin(a), z + d)) for a in [math.tau * k / n for k in range(n)]]; s.bm.faces.new(c); s.paint(c, W)

def muscle():
    P, C, M = Bits(), Bits(), Bits()
    rows = []                                                        # bonnet scoop, open at the front
    for z, h, w in ((1.74, .105, .25), (1.6, .125, .27), (1.35, .115, .27), (1.12, .07, .25), (.98, .02, .22)):
        y = .925 + (1.75 - z) * .07; rows.append([(-w - .05, y - .03, z), (-w, y + h * .8, z), (-w * .8, y + h, z), (0, y + h * 1.06, z), (w * .8, y + h, z), (w, y + h * .8, z), (w + .05, y - .03, z)])
    P.sheet_solid(rows, -.012, (0, 1, 0)); C.block([(-.24, .92, 1.6), (.24, .92, 1.6), (.24, 1.03, 1.6), (-.24, 1.03, 1.6), (-.24, .92, 1.66), (.24, .92, 1.66), (.24, 1.02, 1.66), (-.24, 1.02, 1.66)], 0)
    for i in range(6):                                               # slats over the back window
        z = -.66 - i * .12; y = 1.262 - i * .045; w = .6 - i * .012; C.block([(-w, y + .035, z - .1), (w, y + .035, z - .1), (w, y + .05, z - .1), (-w, y + .05, z - .1), (-w, y, z), (w, y, z), (w, y + .015, z), (-w, y + .015, z)], .004)
    for e in (-1, 1):
        C.block([(e * .5 - .012, .99, -1.36), (e * .5 + .012, .99, -1.36), (e * .5 + .012, 1.05, -1.36), (e * .5 - .012, 1.05, -1.36), (e * .5 - .012, 1.23, -.62), (e * .5 + .012, 1.23, -.62), (e * .5 + .012, 1.29, -.62), (e * .5 - .012, 1.29, -.62)], 0)
        M.pipe([(e * 1.03, .22, .98), (e * 1.12, .19, .86), (e * 1.135, .185, .2), (e * 1.135, .185, -.62), (e * 1.17, .185, -.8)], .052); M.pipe([(e * 1.05, .3, .98), (e * 1.13, .27, .84), (e * 1.14, .26, .2), (e * 1.14, .265, -.5)], .03)
        C.block([(e * 1.0 - .1, .0 + .13, 1.98), (e * 1.0 + .1, .13, 1.98), (e * 1.0 + .1, .155, 1.98), (e * 1.0 - .1, .155, 1.98), (e * .93 - .09, .13, 2.3), (e * .93 + .09, .13, 2.3), (e * .93 + .09, .15, 2.3), (e * .93 - .09, .15, 2.3)], 0)
    C.block([(-.72, .93, -2.06), (.72, .93, -2.06), (.72, 1.075, -2.12), (-.72, 1.075, -2.12), (-.72, .97, -1.82), (.72, .97, -1.82), (.72, .985, -1.82), (-.72, .985, -1.82)], .006)        # tail lip
    return dict(paint=P, carbon=C, metal=M)

def longtail():
    P, C, M = Bits(), Bits(), Bits()
    side = [(-.25, 1.07, 1.075), (-.6, 1.05, 1.17), (-1.1, .97, 1.24), (-1.7, .88, 1.25), (-2.3, .8, 1.25), (-2.72, .74, 1.22)]                   # shark fin
    P.sheet_solid([[(-.011, lo, z), (-.011, lo + (hi - lo) * .5, z), (-.011, hi, z)] for z, lo, hi in side], .022, (1, 0, 0))
    for e in (-1, 1):                                                # covers over the back wheels
        rows = [];
        for t in (0, .12, .4, .7, .9, 1):                            # flush with the body: curved in at every edge, and reaching back into the tail
            row = []
            for u in (-1, -.93, -.75, -.45, -.1, .25, .6, .82, .94, 1): z = -1.31 + (u * .46 if u > 0 else u * .74); top = .2 + .63 * math.sqrt(max(0, 1 - (u if u > 0 else abs(u) ** 2.4) ** 2)) ** .8; row.append((e * (1.156 - .1 * max(0, abs(u) - .6) ** 1.6 * 3 - .09 * max(0, t - .7) ** 1.5 * 5 - .03 * (1 - t) ** 4), .16 + t * (top - .16), z))
            rows.append(row)
        P.sheet_solid(rows, -.05, (e, 0, 0)); M.pipe([(e * 1.12, .4, -1.31), (e * 1.15, .4, -1.31)], .03, 10)
        for i, y in enumerate((.36, .5)): C.block([(e * 1.0, y, 2.12), (e * 1.14, y + .02, 2.1), (e * 1.14, y + .035, 2.1), (e * 1.0, y + .015, 2.12), (e * .93, y - .02, 2.36), (e * 1.06, y, 2.34), (e * 1.06, y + .014, 2.34), (e * .93, y - .006, 2.36)], 0)     # small wings on the nose
    rows = [[(x * k, y + math.sqrt(max(0, 1 - x * x)) * h, z) for x in (-1, -.8, -.4, 0, .4, .8, 1)] for z, k, y, h in ((.28, .15, 1.07, .1), (.1, .165, 1.07, .115), (-.3, .13, 1.06, .09), (-.75, .05, 1.02, .05))]; P.sheet_solid(rows, -.01, (0, 1, 0))            # air intake on the roof
    C.block([(-.13, 1.06, .2), (.13, 1.06, .2), (.11, 1.145, .2), (-.11, 1.145, .2), (-.13, 1.06, .24), (.13, 1.06, .24), (.11, 1.14, .24), (-.11, 1.14, .24)], 0)
    return dict(paint=P, carbon=C, metal=M)

def rally():
    P, C, M, L = Bits(), Bits(), Bits(), Bits()
    for e in (-1, 1):
        for cz in (1.49, -1.31):                                     # squared-off arches
            A = [math.radians(v) for v in range(4, 180, 11)]; rows = []
            for r, x in ((.425, 1.12), (.43, 1.205), (.5, 1.2), (.56, 1.12)): rows.append([(e * x, .4 + r * min(1, 1.12 * math.sin(a)), cz + r * max(-.96, min(.96, 1.15 * math.cos(a)))) for a in A])
            P.sheet_solid(rows, .006, (e, 0, 0))
            C.block([(e * 1.13 - .11, .07, cz - .5), (e * 1.13 + .07, .07, cz - .5), (e * 1.13 + .07, .4, cz - .47), (e * 1.13 - .11, .4, cz - .47), (e * 1.13 - .11, .07, cz - .49), (e * 1.13 + .07, .07, cz - .49), (e * 1.13 + .07, .4, cz - .46), (e * 1.13 - .11, .4, cz - .46)], 0)     # mud flaps
    rows = [[(x * k, y + (1 - abs(x) ** 4) * h, z) for x in (-1, -.85, -.4, 0, .4, .85, 1)] for z, k, y, h in ((.42, .24, 1.385, .11), (.2, .25, 1.4, .115), (-.1, .22, 1.41, .07), (-.32, .18, 1.41, .01))]; P.sheet_solid(rows, -.01, (0, 1, 0))                             # roof vent
    C.block([(-.21, 1.385, .33), (.21, 1.385, .33), (.2, 1.48, .33), (-.2, 1.48, .33), (-.21, 1.385, .37), (.21, 1.385, .37), (.2, 1.475, .37), (-.2, 1.475, .37)], 0)
    C.block([(-.6, .6, 2.1), (.6, .6, 2.1), (.58, .83, 2.08), (-.58, .83, 2.08), (-.58, .6, 2.25), (.58, .6, 2.25), (.56, .81, 2.23), (-.56, .81, 2.23)], .03)      # night lamps: kept below the bonnet line so they never block the view from the driver's seat
    for x in (-.42, -.14, .14, .42): M.pipe([(x, .71, 2.2), (x, .71, 2.31)], .108, 20); L.drum(x, .71, 2.2, .095, .1)
    C.sheet_solid([[(u * .84, y - .05 * abs(u) ** 3, -1.985 + z + .2 * abs(u) ** 2.6) for u in (-1, -.85, -.6, -.3, 0, .3, .6, .85, 1)] for y, z in ((.845, .02), (.87, -.005), (.985, .0), (1.012, .04))], .03, (0, 0, 1))       # panel under the back lights
    for e in (-1, 1): M.pipe([(e * .5, .46, 2.05), (e * .5, .45, 2.27), (e * .5, .62, 2.2)], .02, 8)
    M.pipe([(-.62, .45, 2.27), (.62, .45, 2.27)], .024, 10)
    return dict(paint=P, carbon=C, metal=M, lamp=L)
finish({n: f() for n, f in (('muscle', muscle), ('longtail', longtail), ('rally', rally))}, 60, 'carparts.glb')
