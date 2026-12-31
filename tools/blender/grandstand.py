# Models one 10.5 m bay of grandstand in Blender, in four sizes and two levels of detail, with soft shading baked in.
# Run from the repository folder: python3 tools/blender/grandstand.py    Needs: pip install bpy
# Bays are repeated side by side by js/places3d.js. In Blender x runs along the front, y goes back, z is up.
import bpy, bmesh, math, os
from mathutils import Vector
L, RISE, RUN = 10.5, .52, .95
SIZES = {'main': (11, True), 'mid_roof': (9, True), 'mid': (9, False), 'small': (6, False)}
CONCRETE, DARK, STEEL, WHITE, SKIN, YELLOW, PANEL = (.36,.355,.34), (.035,.037,.04), (.42,.44,.47), (.72,.72,.7), (.66,.67,.69), (.75,.5,.03), (.5,.53,.57)

class Part:
    """Collects shapes that share a material; every corner remembers its colour."""
    def __init__(s): s.bm = bmesh.new(); s.col = s.bm.verts.layers.float_color.new('Paint')
    def paint(s, verts, c):
        for v in verts: v[s.col] = (*c, 1)
    def box(s, x0, x1, y0, y1, z0, z1, c, bevel=0, cuts=0, lit=False):
        r = bmesh.ops.create_cube(s.bm, size=1); vs = r['verts']
        for v in vs: v.co = Vector((x0 if v.co.x < 0 else x1, y0 if v.co.y < 0 else y1, z0 if v.co.z < 0 else z1))
        geo = set(vs)
        if cuts:
            long = [e for e in {e for v in vs for e in v.link_edges} if abs((e.verts[0].co - e.verts[1].co).x) > .5]; q = bmesh.ops.subdivide_edges(s.bm, edges=long, cuts=cuts, use_grid_fill=True); geo |= {g for g in q['geom'] if isinstance(g, bmesh.types.BMVert)}
        elif bevel:
            q = bmesh.ops.bevel(s.bm, geom=list({e for v in vs for e in v.link_edges}), offset=bevel, segments=1, affect='EDGES'); geo = {v for f in q['faces'] for v in f.verts} | {v for v in vs if v.is_valid}
        s.paint([v for v in geo if v.is_valid], c)
        if lit:                                                      # 1 = skip the shading bake, .5 = half strength
            for v in geo:
                if v.is_valid: v[s.col] = (*c, 1 - float(lit))
    def tube(s, pts, r, c, sides=6):
        pts = [Vector(p) for p in pts]; rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); u = d.cross(Vector((1, 0, 0)) if abs(d.x) < .9 else Vector((0, 0, 1))).normalized(); w = d.cross(u)
            ring = [s.bm.verts.new(p + (u * math.cos(a) + w * math.sin(a)) * r) for a in [math.tau * k / sides for k in range(sides)]]; s.paint(ring, c); rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for k in range(sides): s.bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    def sheet(s, grid, c):
        vs = [[s.bm.verts.new(p) for p in row] for row in grid]
        for row in vs: s.paint(row, c)
        for a, b in zip(vs, vs[1:]):
            for k in range(len(a) - 1): s.bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))

def build(rows, roof, hi):
    body, tint = Part(), Part(); top = 1.4 + rows * RISE; back = 1 + rows * RUN; X = L / 2; tunnel = rows >= 9; cuts = 6 if hi else 2
    hole = lambda r: tunnel and 2 <= r <= 4
    for r in range(rows):                                            # terraces
        y0, y1, z = 1 + (r - .5) * RUN, 1 + (r + .5) * RUN, 1.4 + r * RISE
        for a, b in ([(-X, -1.6), (1.6, X)] if hole(r) else [(-X, X)]): body.box(a, b, y0, y1 + .02, z - RISE - .12, z, CONCRETE, cuts=max(1, cuts // 2) if hole(r) else cuts)
        if not hole(r):                                              # stairway down the middle, with yellow edges
            body.box(-.55, .55, y0 - .3, y0 + .02, z - RISE, z - RISE / 2, CONCRETE); body.box(-.55, .55, y0 - .315, y0 - .27, z - RISE / 2 - .04, z - RISE / 2 + .006, YELLOW); body.box(-.55, .55, y0 - .015, y0 + .03, z - .04, z + .006, YELLOW)
        for n in range(17):                                          # seats
            x = -X + .45 + n * .6
            if abs(x) < .7 or hole(r) and abs(x) < 1.75: continue
            if hi:
                y = y0 + .52; tint.sheet([[(x - .22, y - .3, z + .40), (x + .22, y - .3, z + .40)], [(x - .23, y - .26, z + .43), (x + .23, y - .26, z + .43)], [(x - .22, y + .06, z + .40), (x + .22, y + .06, z + .40)], [(x - .22, y + .13, z + .47), (x + .22, y + .13, z + .47)], [(x - .2, y + .2, z + .82), (x + .2, y + .2, z + .82)]], (1, 1, 1)); body.box(x - .03, x + .03, y - .05, y + .05, z, z + .4, DARK)
        if not hi:
            for a, b in ([(-X + .2, -1.7), (1.7, X - .2)] if hole(r) else [(-X + .2, -.7), (.7, X - .2)]): y = y0 + .52; tint.sheet([[(a, y - .28, z + .41), (b, y - .28, z + .41)], [(a, y + .08, z + .42), (b, y + .08, z + .42)], [(a, y + .18, z + .8), (b, y + .18, z + .8)]], (1, 1, 1))
    if tunnel:                                                       # the way in, under the third row
        z, y0, y1 = 1.4 + RISE, 1 + 1.5 * RUN, 1 + 4.5 * RUN; body.box(-1.5, 1.5, y0, y1 + 1.6, z - .15, z, CONCRETE); h = 1.4 + 5 * RISE
        for e in (-1, 1):
            a, b = sorted((e * 1.5, e * 1.68)); body.box(a, b, y0, y1, z, h + .55, WHITE, .02 if hi else 0); body.box(a, b, y1, y1 + 1.6, z, h + .2, DARK)
        body.box(-1.5, 1.5, y1 + 1.5, y1 + 1.6, z, h + .2, DARK); body.box(-1.68, 1.68, y1 - .15, y1, h - .42, h + .55, WHITE, .02 if hi else 0); tint.box(-1.5, 1.5, y1 - .18, y1 - .15, h - .05, h + .4, (1, 1, 1))
        for e in (-1, 1): body.tube([(e * 1.59, y0, h + .6), (e * 1.59, y1, h + .6)], .03, STEEL, 6 if hi else 3)
    body.box(-X, X, -.02, .16, -2.5, 1.72, WHITE, cuts=cuts, lit=True); body.box(-X, X, .16, .56, -2.5, .92, CONCRETE, cuts=cuts); tint.box(-X, X, -.05, -.02, 1.28, 1.62, (1, 1, 1), cuts=cuts)   # front wall
    for z in ((2.0, 2.3, 2.6) if hi else (2.6,)): body.tube([(-X, .07, z), (X, .07, z)], .028, STEEL, 6 if hi else 3)
    for k in range(8 if hi else 4): x = -X + (k + .5) * L / (8 if hi else 4); body.tube([(x, .07, 1.7), (x, .07, 2.6)], .024, STEEL, 5 if hi else 3)
    for x in (-3.65, 3.65):                                          # frame below: sloping beams, columns, braces
        a, b = Vector((x, 1, .7)), Vector((x, back, top - .75)); body.tube([a, b], .26, CONCRETE, 4)
        for t in (.35, .68): p = a.lerp(b, t); body.box(x - .2, x + .2, p.y - .2, p.y + .2, -2.5, p.z, CONCRETE)
        body.box(x - .18, x + .18, back - .1, back + .26, -2.5, top + (3.4 if roof else 1.2), STEEL, .03 if hi else 0)
        body.tube([(x, a.lerp(b, .68).y, 0), (x, back, top - 1.2)], .07, STEEL, 5 if hi else 3)
    n = 42 if hi else 10; rib = lambda k: .05 if k % 2 else 0         # back wall, ribbed sheet with an open concourse beneath
    xs = [-X + L * k / n for k in range(n + 1)]; body.sheet([[(x, back + .3 + rib(k), z) for k, x in enumerate(xs)] for z in (2.7, (2.7 + top) / 2, top + 1.15)], PANEL); body.box(-X, X, back - .1, back + .5, 2.45, 2.7, CONCRETE, cuts=cuts); body.box(-X, X, back + .22, back + .42, top + 1.1, top + 1.24, STEEL, cuts=cuts); tint.box(-X, X, back + .36, back + .4, top + .1, top + .6, (1, 1, 1), cuts=1)
    if roof:
        def skin(t): return (back + 1.3 - t * (back + 2.3), top + 3.45 + 1.9 * math.sin(t * 1.75) * (1 - .22 * t))      # t = 0 at the back, 1 at the front edge
        seg = 9 if hi else 4; body.sheet([[(x, skin(i / seg)[0], skin(i / seg)[1] + rib(k)) for k, x in enumerate(xs)] for i in range(seg + 1)], SKIN)
        fy, fz = skin(1); tint.box(-X, X, fy - .12, fy + .02, fz - .42, fz + .16, (1, 1, 1), cuts=cuts); body.box(-X, X, fy - .02, fy + .3, fz - .46, fz - .4, STEEL, cuts=cuts); by, bz = skin(0); body.tube([(-X, by + .06, bz - .02), (X, by + .06, bz - .02)], .1, STEEL, 6 if hi else 3)
        for x in (-3.65, 3.65):
            m = 8 if hi else 4; up = [Vector((x, skin(i / m)[0], skin(i / m)[1] - .16)) for i in range(m + 1)]; lo = [Vector((x, back + .08 - t * (back + .9), top + .9 + (up[-1].z - .1 - top - .9) * math.sin(t * math.pi / 2) ** .8)) for t in [i / m for i in range(m + 1)]]
            body.tube(up, .09, WHITE, 6 if hi else 4); body.tube(lo, .085, WHITE, 6 if hi else 4)
            for i in range(m): body.tube([lo[i], up[i + 1]] if i % 2 else [up[i], lo[i + 1]], .045, WHITE, 5 if hi else 3)
            body.tube([(x, back + .1, top + 3.3), up[0]], .08, WHITE, 5 if hi else 3)
        for t in ((.1, .3, .5, .7, .9) if hi else (.3, .75)): y, z = skin(t); body.box(-X, X, y - .05, y + .05, z - .16, z - .04, STEEL)
        if hi:
            for x in (-3.2, 0, 3.2):                                 # floodlights and speakers under the front edge
                y, z = skin(.93); body.box(x - .45, x + .45, y - .15, y + .15, z - .62, z - .3, DARK, .02); body.box(x - .4, x + .4, y + .15, y + .17, z - .58, z - .34, (.9, .88, .8))
            y, z = skin(.55); body.box(-.3, .3, y - .3, y + .3, z - .75, z - .2, DARK, .05)
    return body, tint

def to_object(part, name):
    bmesh.ops.recalc_face_normals(part.bm, faces=part.bm.faces); bmesh.ops.triangulate(part.bm, faces=part.bm.faces); m = bpy.data.meshes.new(name); part.bm.to_mesh(m); part.bm.free(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o

# Bakes and exports a set of models. models = {name: {part: Part}}; each is shaded as if a copy stood on either side.
# mix(paint, sky) turns a corner's paint and its share of open sky into the stored colour; smooth = rounded shading, one value per point.
def finish(models, bay, out, keep=None, mix=None, smooth=False):
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 96; S.world = bpy.data.worlds.new('sky'); S.world.light_settings.distance = 9
    made = []; plain = bpy.data.materials.new('white')
    for name, parts in models.items():
            objs = [to_object(p, f'{name}_{k}') for k, p in parts.items()]; ghosts = []
            for o in objs:
                o.data.materials.append(plain)
                if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
                for e in (-1, 1): g = bpy.data.objects.new('neighbour', o.data); g.location.x = e * bay; S.collection.objects.link(g); ghosts.append(g)
            for g in ghosts: g.hide_select = True
            for o in objs:                                           # how much open sky each corner sees, mixed into its colour
                me = o.data; ao = me.color_attributes.new('Sky', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = ao; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
                bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); paint, mixed = me.color_attributes['Paint'], me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); two_sided = 1
                if mix:
                    sky = [[] for _ in me.vertices]
                    for i, l in enumerate(me.loops): sky[l.vertex_index].append(ao.data[i].color[0])
                    for i, l in enumerate(me.loops): v = sky[l.vertex_index]; mixed.data[i].color = mix(paint.data[l.vertex_index].color, sum(v) / len(v))
                else:
                  for i, l in enumerate(me.loops): k = .16 + .84 * ao.data[i].color[0] ** .85; c = paint.data[l.vertex_index].color; k = 1 - (1 - k) * c[3]; mixed.data[i].color = (c[0] * k, c[1] * k, c[2] * k, 1)
                me.color_attributes.remove(me.color_attributes['Sky']); me.color_attributes.remove(me.color_attributes['Paint']); me.color_attributes.active_color = me.color_attributes['Color']; me.color_attributes.render_color_index = 0; print(o.name, len(me.polygons), 'triangles', flush=True)
            for g in ghosts: bpy.data.objects.remove(g)
            for o in objs: o.hide_render = True; made.append(o)
    if keep: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(keep))
    for o in made: o.hide_render = False
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(out), export_format='GLB', export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_normals=True, export_texcoords=False, export_animations=False)
    print('Now shrink it for the game: node tools/blender/pack-stand.mjs', out, os.path.getsize(out))
def main():
    finish({f'{size}_{lod}': dict(zip(('body', 'tint'), build(*SIZES[size], lod == 'hi'))) for size in SIZES for lod in ('hi', 'lo')}, L, 'stand.glb')
if __name__ == '__main__': main()
