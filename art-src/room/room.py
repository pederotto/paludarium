# The room the tank stands in, path-traced (Cycles). Everything here is modelled by this script: no downloaded model, no photo.
#
#   blender -b --factory-startup -P art-src/room/room.py -- <what> [samples] [width]
#     what: title    the title screen's view (one picture, evening)
#           day | dusk | glow   what is seen from the tank's place, all round (equirectangular): daylight from the window, the
#                    evening with the lamps on, and what the tank's own lamp puts into the room (nothing else lit)
#           wood     the top of the stand, a flat tile
# Centimetres / 100 = metres. Blender's axes: x right, y INTO the back wall (three.js -z), z up, the floor at 0.
# The tank stands over the origin, its base about 0.72 m up. render/backdrop.js holds the same numbers (ROOM, EYE, TITLE).
import bpy, sys, math, random, os
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['title']
WHAT = args[0]; SPP = int(args[1]) if len(args) > 1 else 64; WIDTH = int(args[2]) if len(args) > 2 else 1280
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
X0, X1, BACK, FRONT, H = -2.8, 2.6, 1.9, -3.4, 2.55
R = random.Random(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
C = bpy.context.collection

# --- materials ------------------------------------------------------------------------------------------------------------------
def mat(name, col, rough=0.6, metal=0.0, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m, m.node_tree, b
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)
def noise_bump(t, b, scale, strength, detail=6, dist=0.002, coord='Object', stretch=None):
    tc = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    src = tc.outputs[coord]
    if stretch: mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; t.links.new(src, mp.inputs[0]); src = mp.outputs[0]
    t.links.new(src, n.inputs['Vector']); bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = strength; bu.inputs['Distance'].default_value = dist
    t.links.new(n.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal']); return n
def wood(name, dark, light, rough=0.45, axis=(1, 14, 14), scale=2.2, coat=0.0):
    m, t, b = mat(name, light, rough)
    tc = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = axis
    oi = t.nodes.new('ShaderNodeObjectInfo'); add = t.nodes.new('ShaderNodeVectorMath'); add.operation = 'ADD'
    mul = t.nodes.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; mul.inputs['Scale'].default_value = 37
    cx = t.nodes.new('ShaderNodeCombineXYZ'); t.links.new(oi.outputs['Random'], cx.inputs[0]); t.links.new(oi.outputs['Random'], cx.inputs[1])
    t.links.new(cx.outputs[0], mul.inputs[0]); t.links.new(tc.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], add.inputs[0]); t.links.new(mul.outputs[0], add.inputs[1])
    warp = t.nodes.new('ShaderNodeTexNoise'); warp.inputs['Scale'].default_value = scale; warp.inputs['Detail'].default_value = 8; warp.inputs['Roughness'].default_value = 0.62; warp.inputs['Distortion'].default_value = 0.6
    fine = t.nodes.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = scale * 9; fine.inputs['Detail'].default_value = 4
    t.links.new(add.outputs[0], warp.inputs['Vector']); t.links.new(add.outputs[0], fine.inputs['Vector'])
    ramp = t.nodes.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements; e[0].position = 0.34; e[0].color = (*dark, 1); e[1].position = 0.68; e[1].color = (*light, 1)
    mixn = t.nodes.new('ShaderNodeMath'); mixn.operation = 'MULTIPLY_ADD'; mixn.inputs[1].default_value = 0.8; t.links.new(warp.outputs[0], mixn.inputs[0])
    f2 = t.nodes.new('ShaderNodeMath'); f2.operation = 'MULTIPLY'; f2.inputs[1].default_value = 0.2; t.links.new(fine.outputs[0], f2.inputs[0]); t.links.new(f2.outputs[0], mixn.inputs[2])
    t.links.new(mixn.outputs[0], ramp.inputs[0])
    hsv = t.nodes.new('ShaderNodeHueSaturation'); vr = t.nodes.new('ShaderNodeMapRange'); vr.inputs['To Min'].default_value = 0.72; vr.inputs['To Max'].default_value = 1.22
    t.links.new(oi.outputs['Random'], vr.inputs['Value']); t.links.new(vr.outputs[0], hsv.inputs['Value']); t.links.new(ramp.outputs[0], hsv.inputs['Color']); t.links.new(hsv.outputs[0], b.inputs['Base Color'])
    bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.25; bu.inputs['Distance'].default_value = 0.001; t.links.new(mixn.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal'])
    return m

# --- shapes ---------------------------------------------------------------------------------------------------------------------
def put(o, m): o.data.materials.clear(); o.data.materials.append(m); return o
def box(sx, sy, sz, x, y, z, m, bevel=0.0, rz=0.0):
    v = [(i * sx / 2, j * sy / 2, k * sz / 2) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    me = bpy.data.meshes.new('b'); me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); me.update()
    o = bpy.data.objects.new('b', me); C.objects.link(o); o.location = (x, y, z); o.rotation_euler = (0, 0, rz)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    return put(o, m)
def ball(r, loc, m, sub=2):
    key = 'ico%d' % sub; me = bpy.data.meshes.get(key)
    if not me:
        import bmesh; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); me = bpy.data.meshes.new(key); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
    me = me.copy(); o = bpy.data.objects.new('s', me); C.objects.link(o); o.location = loc; o.scale = (r, r, r); return put(o, m)
def lathe(profile, x, y, z, m, seg=48):
    v, f = [], []
    for i in range(seg):
        a = i / seg * math.tau
        for r, h in profile: v.append((r * math.cos(a), r * math.sin(a), h))
    n = len(profile)
    for i in range(seg):
        for k in range(n - 1): f.append((i * n + k, ((i + 1) % seg) * n + k, ((i + 1) % seg) * n + k + 1, i * n + k + 1))
    me = bpy.data.meshes.new('l'); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new('l', me); C.objects.link(o); o.location = (x, y, z)
    for p in me.polygons: p.use_smooth = True
    return put(o, m)
def tube(pts, r0, r1, m, seg=8):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 3; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1); sp.points[i].radius = r0 + (r1 - r0) * i / max(1, len(pts) - 1)
    o = bpy.data.objects.new('t', cu); C.objects.link(o); cu.materials.append(m); return o
def leaf(base, dirv, up, length, width, m, droop=0.35, fold=0.18, point=0.62, lobes=0):
    d = Vector(dirv).normalized(); side = d.cross(Vector(up)).normalized(); nrm = side.cross(d).normalized(); n = 14; v, f = [], []
    for i in range(n + 1):
        t = i / n; w = width * (math.sin(math.pi * t ** point) ** 0.75) * 0.5 if 0 < t < 1 else 0.0008
        c = Vector(base) + d * (length * t) - Vector((0, 0, 1)) * droop * length * t * t
        for s in (-1, -0.5, 0, 0.5, 1): v.append(tuple(c + side * w * s + nrm * (abs(s) * fold * w + math.sin(t * 9 + s) * 0.012 * length * abs(s))))
    for i in range(n):
        for k in range(4): a = i * 5 + k; f.append((a, a + 1, a + 6, a + 5))
    me = bpy.data.meshes.new('leaf'); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new('leaf', me); C.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return put(o, m)
def light(kind, loc, energy, col, size=0.3, rot=None, sy=None):
    l = bpy.data.lights.new('L', kind); l.energy = energy; l.color = col
    if kind == 'AREA': l.size = size; 
    if kind == 'AREA' and sy: l.shape = 'RECTANGLE'; l.size_y = sy
    if kind in ('POINT', 'SPOT'): l.shadow_soft_size = size
    o = bpy.data.objects.new('L', l); C.objects.link(o); o.location = loc
    if rot: o.rotation_euler = rot
    return o
def glow(name, col, power):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = power
    o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m

EVENING = WHAT in ('title', 'dusk'); DAY = WHAT == 'day'; GLOW = WHAT == 'glow'

plaster, t, b = mat('plaster', srgb('5d6a62'), 0.92); noise_bump(t, b, 14, 0.35, 10, 0.004)
ceil, _, _ = mat('ceil', srgb('cfc9bd'), 0.95)
white, t, b = mat('paint', srgb('d8d2c4'), 0.42)
oak = wood('oak', srgb('5a3a22'), srgb('9a6b42'), 0.36, (14, 1, 14), 1.6)
walnut = wood('walnut', srgb('2c1b12'), srgb('6b4429'), 0.42, (1, 14, 14), 2.0)
brass, _, _ = mat('brass', srgb('b08a4a'), 0.28, 1.0)
black, _, _ = mat('black', srgb('16181a'), 0.35, 0.6)
terra, t, b = mat('terra', srgb('9c5a3c'), 0.85); noise_bump(t, b, 40, 0.3, 6, 0.002)
soil, t, b = mat('soil', srgb('1d140d'), 1.0); noise_bump(t, b, 90, 1.0, 6, 0.01)
cream, _, _ = mat('cream', srgb('cbbfa9'), 0.5)
def leafmat(name, col, rough=0.35):
    m, t, b = mat(name, col, rough); b.inputs['Subsurface Weight'].default_value = 0.0
    if 'Transmission Weight' in b.inputs: b.inputs['Transmission Weight'].default_value = 0.0
    tr = t.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (col[0] * 1.6, col[1] * 1.9, col[2] * 0.7, 1); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = 0.28
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0]); return m
ficus = [leafmat('ficus%d' % i, srgb(c), 0.22) for i, c in enumerate(['23402a', '2c4a2c', '37552f', '1d3626'])]
pothos = [leafmat('pothos%d' % i, srgb(c), 0.35) for i, c in enumerate(['4f7a34', '5f8a3c', '3f6a30'])]
stemm, _, _ = mat('stem', srgb('4a3a22'), 0.7)

if WHAT == 'wood':
    # the stand's veneer: planks of walnut 12.5 cm wide, one metre square, lit by nothing but white all round (its plain colour)
    for i in range(8): box(1.0, 0.1242, 0.02, 0, -0.4375 + i * 0.125, 0, walnut, 0.0008)
    box(1.1, 1.1, 0.01, 0, 0, -0.03, black)
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); C.objects.link(co); S.camera = co; co.location = (0, 0, 2); cam.type = 'ORTHO'; cam.ortho_scale = 1.0
    S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; next(n for n in S.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (1, 1, 1, 1)
    S.render.engine = 'CYCLES'; S.cycles.samples = 32; S.view_settings.view_transform = 'Standard'; S.render.resolution_x = S.render.resolution_y = WIDTH; S.render.filepath = os.path.join(OUT, 'wood.png')
    bpy.ops.render.render(write_still=True); print('DONE wood'); sys.exit(0)

# --- the shell ------------------------------------------------------------------------------------------------------------------
WX0, WX1, WZ0, WZ1 = -2.12, -0.98, 0.86, 2.12        # the window in the back wall
cx, cy = (X0 + X1) / 2, (BACK + FRONT) / 2
# floor: boards 14 cm wide running away from the viewer, ends staggered
bw = 0.14; x = X0
while x < X1:
    y = FRONT - R.random() * 1.6
    while y < BACK:
        ln = 1.2 + R.random() * 1.1; y1 = min(y + ln, BACK + 0.05)
        if y1 > FRONT: box(bw - 0.0025, y1 - y - 0.0025, 0.02, x + bw / 2, (y + y1) / 2, -0.01 + R.random() * 0.0006, oak, 0.0012)
        y += ln
    x += bw
box(X1 - X0 + 1, BACK - FRONT + 1, 0.02, cx, cy, -0.035, black)
box(X1 - X0 + 0.4, BACK - FRONT + 0.4, 0.1, cx, cy, H + 0.05, ceil)
T = 0.22
box(WX0 - X0 + 0.2, T, H, (X0 - 0.2 + WX0) / 2, BACK + T / 2, H / 2, plaster); box(X1 - WX1 + 0.2, T, H, (WX1 + X1 + 0.2) / 2, BACK + T / 2, H / 2, plaster)
box(WX1 - WX0, T, WZ0, (WX0 + WX1) / 2, BACK + T / 2, WZ0 / 2, plaster); box(WX1 - WX0, T, H - WZ1, (WX0 + WX1) / 2, BACK + T / 2, (WZ1 + H) / 2, plaster)
box(T, BACK - FRONT + 0.4, H, X0 - T / 2, cy, H / 2, plaster); box(T, BACK - FRONT + 0.4, H, X1 + T / 2, cy, H / 2, plaster); box(X1 - X0 + 0.4, T, H, cx, FRONT - T / 2, H / 2, plaster)
for sx, sy, px, py in [(X1 - X0, 0.018, cx, BACK - 0.009), (0.018, BACK - FRONT, X0 + 0.009, cy), (0.018, BACK - FRONT, X1 - 0.009, cy)]:
    box(sx, sy, 0.11, px, py, 0.055, white, 0.004)
# window: frame, glazing bars, sill, curtains
fr = 0.05; yw = BACK + 0.10
for zz in (WZ0 + fr / 2, WZ1 - fr / 2): box(WX1 - WX0, 0.06, fr, (WX0 + WX1) / 2, yw, zz, white, 0.004)
for xx in (WX0 + fr / 2, WX1 - fr / 2, (WX0 + WX1) / 2): box(fr, 0.06, WZ1 - WZ0, xx, yw, (WZ0 + WZ1) / 2, white, 0.004)
box(WX1 - WX0, 0.045, 0.028, (WX0 + WX1) / 2, yw, WZ0 + (WZ1 - WZ0) * 0.68, white, 0.003)
box(WX1 - WX0 + 0.16, 0.26, 0.032, (WX0 + WX1) / 2, BACK - 0.02, WZ0 - 0.016, white, 0.006)
linen, t, b = mat('linen', srgb('b9ab93'), 0.95); noise_bump(t, b, 160, 0.25, 2, 0.001)
def curtain(xa, xb):
    n = 90; v, f = [], []
    for i in range(n + 1):
        u = i / n; xx = xa + (xb - xa) * u; yy = BACK - 0.09 + math.sin(u * math.tau * 5.5) * 0.028 + math.sin(u * 17 + 1) * 0.008
        for k, zz in enumerate((0.05, 0.9, 1.6, 2.24)): v.append((xx + math.sin(k * 2 + u * 9) * 0.006, yy * (1) + (3 - k) * 0.004 * math.sin(u * 23), zz))
    for i in range(n):
        for k in range(3): a = i * 4 + k; f.append((a, a + 4, a + 5, a + 1))
    me = bpy.data.meshes.new('c'); me.from_pydata(v, [], f); o = bpy.data.objects.new('c', me); C.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    put(o, linen)
curtain(WX0 - 0.34, WX0 + 0.10); curtain(WX1 - 0.06, WX1 + 0.30)
tube([(WX0 - 0.42, BACK - 0.09, 2.26), (WX1 + 0.38, BACK - 0.09, 2.26)], 0.011, 0.011, brass)

# outside: dusk sky, a house across the street with lights on, trees; by day a pale overcast sky and the same house
skyc = {'title': (0.055, 0.10, 0.23), 'dusk': (0.045, 0.085, 0.21), 'day': (0.75, 0.86, 1.0), 'glow': (0, 0, 0)}[WHAT]
sky = glow('sky', skyc, {'title': 2.2, 'dusk': 2.0, 'day': 7.0, 'glow': 0}[WHAT])
t = sky.node_tree; tc = t.nodes.new('ShaderNodeTexCoord'); sepn = t.nodes.new('ShaderNodeSeparateXYZ'); rp = t.nodes.new('ShaderNodeValToRGB')
t.links.new(tc.outputs['Generated'], sepn.inputs[0]); t.links.new(sepn.outputs[1], rp.inputs[0]); em = next(n for n in t.nodes if n.type == 'EMISSION')
if EVENING:
    e = rp.color_ramp.elements; e[0].position = 0.36; e[0].color = (0.55, 0.27, 0.15, 1); e[1].position = 0.62; e[1].color = (0.035, 0.075, 0.22, 1); k = rp.color_ramp.elements.new(0.45); k.color = (0.20, 0.19, 0.34, 1); t.links.new(rp.outputs[0], em.inputs[0])
bpy.ops.mesh.primitive_plane_add(size=1, location=(-3, 44, 8), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (120, 40, 1); put(o, sky)
brick, _, _ = mat('brick', srgb('3a2c28') if not DAY else srgb('8a6a5c'), 0.9); roof, _, _ = mat('roof', srgb('1c1c22') if not DAY else srgb('55505a'), 0.9)
hx, hy = -5.6, 27.0
box(6.4, 4, 5.4, hx, hy, 0.4, brick)
me = bpy.data.meshes.new('r'); me.from_pydata([(hx - 3.5, hy - 2.3, 3.0), (hx + 3.5, hy - 2.3, 3.0), (hx + 3.5, hy + 2.3, 3.0), (hx - 3.5, hy + 2.3, 3.0), (hx - 3.5, hy, 4.7), (hx + 3.5, hy, 4.7)], [], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)]); o = bpy.data.objects.new('r', me); C.objects.link(o); put(o, roof)
lit = glow('litwin', (1.0, 0.60, 0.24), 9.0 if EVENING else 0.0); dim = glow('dimwin', (0.5, 0.35, 0.2), 0.7 if EVENING else 0.05)
for i, (wx, wz) in enumerate([(-2.1, 1.9), (0.2, 1.9), (2.1, 1.9), (-2.1, -0.3), (0.2, -0.3), (2.1, -0.3)]):
    on = i in (1, 5); box(0.8, 0.05, 1.05, hx + wx, hy - 2.02, wz, lit if on else dim)
    box(0.05, 0.08, 1.05, hx + wx, hy - 2.04, wz, white); box(0.8, 0.08, 0.05, hx + wx, hy - 2.04, wz, white)
tree, _, _ = mat('tree', srgb('10160f') if not DAY else srgb('4c5f3c'), 1.0)
for tx, ty, tz, tr in [(-11.5, 25, 1.6, 2.0), (-1.0, 24, 1.0, 1.9), (0.9, 27, 2.0, 2.4), (-13.5, 24, 0.6, 1.8)]:
    for k in range(26):
        a, bb, r = R.random() * 6.28, R.random() * 2 - 1, tr * (0.5 + 0.5 * R.random())
        ball(tr * (0.22 + 0.2 * R.random()), (tx + r * math.cos(a) * math.sqrt(1 - bb * bb), ty + r * math.sin(a) * 0.6, tz + r * bb), tree, 2)

# --- what stands in it ----------------------------------------------------------------------------------------------------------
# right of the tank on the back wall: two oak shelves with books, a jar garden, a brass mister, a trailing pothos; a framed print
def shelf(xa, xb, z): box(xb - xa, 0.22, 0.03, (xa + xb) / 2, BACK - 0.11, z, walnut, 0.003); [box(0.02, 0.18, 0.12, q, BACK - 0.1, z - 0.075, black, 0.002) for q in (xa + 0.12, xb - 0.12)]
shelf(0.95, 2.35, 1.30); shelf(0.95, 2.35, 1.76)
books = ['5b2a24', '27384a', '6a5a34', '30473a', '7a4a2a', '3c3440', 'a08a62', '233230', '80392c', '45566a', 'b5a07a', '2a2a2e']
pages, _, _ = mat('pages', srgb('cfc3a6'), 0.9)
def row(xa, xb, z):
    x = xa
    while x < xb:
        w, h, d = 0.018 + R.random() * 0.03, 0.17 + R.random() * 0.09, 0.13 + R.random() * 0.04; c = R.choice(books); m, _, _ = mat('bk', tuple(v * (0.8 + R.random() * 0.4) for v in srgb(c)), 0.55 + R.random() * 0.3)
        o = box(w, d, h, x + w / 2, BACK - 0.03 - d / 2, z + 0.015 + h / 2, m, 0.002); 
        if R.random() < 0.14: o.rotation_euler = (0, 0.12, 0); x += 0.02
        if R.random() < 0.6: box(w * 1.01, d * 1.005, 0.006, x + w / 2, BACK - 0.03 - d / 2, z + 0.015 + h * (0.75 + 0.1 * R.random()), brass if R.random() < 0.5 else cream)
        x += w + 0.001
row(1.02, 1.50, 1.30); row(1.72, 2.28, 1.76)
box(0.2, 0.15, 0.03, 1.66, BACK - 0.11, 1.33, mat('b1', srgb('6b3a2c'), 0.7)[0], 0.002, 0.1); box(0.19, 0.14, 0.026, 1.655, BACK - 0.11, 1.358, mat('b2', srgb('2f4650'), 0.7)[0], 0.002, -0.06)
glass = bpy.data.materials.new('glass'); glass.use_nodes = True; gb = next(n for n in glass.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); gb.inputs['Transmission Weight'].default_value = 1; gb.inputs['Roughness'].default_value = 0.02; gb.inputs['IOR'].default_value = 1.45; gb.inputs['Base Color'].default_value = (0.92, 0.98, 0.95, 1)
moss, t, b = mat('moss', srgb('4d6b22'), 1.0); noise_bump(t, b, 120, 1.0, 5, 0.01)
def jar(x, z, r, h, y=BACK - 0.11):
    lathe([(0.001, 0), (r, 0), (r * 1.02, h * 0.1), (r, h * 0.75), (r * 0.72, h * 0.92), (r * 0.72, h), (r * 0.69, h), (r * 0.69, h * 0.92), (r * 0.965, h * 0.74), (r * 0.985, h * 0.1), (r * 0.96, 0.006), (0.001, 0.006)], x, y, z, glass)
    lathe([(0.001, 0.008), (r * 0.95, 0.008), (r * 0.95, h * 0.16), (0.001, h * 0.2)], x, y, z, soil)
    for k in range(9):
        a = R.random() * 6.28; q = R.random() ** 0.5 * r * 0.65; ball(r * (0.22 + 0.16 * R.random()), (x + q * math.cos(a), y + q * math.sin(a), z + h * 0.18), moss, 3)
    for k in range(16):
        a = R.random() * 6.28; leaf((x, y, z + h * 0.2), (math.cos(a), math.sin(a), 1.4 + R.random()), (0, 0, 1), h * (0.3 + R.random() * 0.22), r * 0.24, R.choice(pothos), 0.5)
    lathe([(0.001, h), (r * 0.7, h), (r * 0.74, h + 0.02), (0.001, h + 0.024)], x, y, z, walnut)
jar(1.95, 1.315, 0.075, 0.2); jar(2.16, 1.315, 0.055, 0.15)
lathe([(0.001, 0), (0.042, 0), (0.044, 0.09), (0.03, 0.125), (0.013, 0.14), (0.013, 0.17), (0.001, 0.175)], 1.80, BACK - 0.1, 1.315, brass); tube([(1.80, BACK - 0.1, 1.48), (1.755, BACK - 0.1, 1.495)], 0.006, 0.005, brass)
# pothos on the upper shelf, trailing
lathe([(0.001, 0), (0.055, 0), (0.07, 0.115), (0.062, 0.115), (0.055, 0.1), (0.001, 0.1)], 1.14, BACK - 0.11, 1.775, cream)
for v in range(11):
    a = R.random() * 6.28; pts = [Vector((1.14, BACK - 0.11, 1.88))]; dx, dy = math.cos(a) * 0.045, -abs(math.sin(a)) * 0.035; L = 7 + int(R.random() * 14)
    for k in range(L): pts.append(pts[-1] + Vector((dx * math.exp(-k * 0.32) + (R.random() - 0.5) * 0.012, dy * math.exp(-k * 0.3) + (R.random() - 0.5) * 0.006, 0.03 if k < 1 else -0.012 - min(k, 6) * 0.0055)))
    tube([tuple(p) for p in pts], 0.0022, 0.0014, pothos[2])
    for k in range(1, len(pts)): s = 1 if k % 2 else -1; leaf(pts[k], (s * 0.8 + R.random() * 0.4 - 0.2, -0.7, 0.35 - k * 0.05), (0, 0, 1), 0.055 + R.random() * 0.03, 0.048, R.choice(pothos), 0.5, 0.2, 0.5)
# a framed print: a pressed fern, drawn with leaves on paper
box(0.36, 0.022, 0.48, 0.50, BACK - 0.011, 1.62, black, 0.003); box(0.325, 0.004, 0.445, 0.50, BACK - 0.0235, 1.62, cream)
fm, _, _ = mat('print', srgb('3f5236'), 1.0)
for i in range(17):
    zz = 1.45 + i * 0.019; ln = 0.095 * math.sin(math.pi * min(1, (i + 2.5) / 19)) ** 0.8
    for s in (-1, 1): leaf((0.5, BACK - 0.0265, zz), (s, 0, 0.45), (0, -1, 0), ln, 0.014, fm, 0, 0)
box(0.003, 0.002, 0.36, 0.5, BACK - 0.0262, 1.62, fm)
box(0.085, 0.01, 0.085, 0.82, BACK - 0.005, 1.05, white, 0.003); box(0.052, 0.014, 0.052, 0.82, BACK - 0.007, 1.05, white, 0.003)   # the light switch, a metre up
# a rubber plant in a terracotta pot, between the window and the tank
px, py = -0.78, 1.30
lathe([(0.001, 0), (0.125, 0), (0.165, 0.27), (0.18, 0.27), (0.18, 0.315), (0.155, 0.315), (0.15, 0.28), (0.001, 0.28)], px, py, 0, terra); lathe([(0.001, 0.281), (0.15, 0.281)], px, py, 0, soil); lathe([(0.001, 0), (0.2, 0), (0.21, 0.025), (0.001, 0.02)], px, py, 0, terra)
for s in range(4):
    a = s * 1.7 + 0.4; h = [1.15, 0.92, 0.75, 1.02][s]; lean = [0.10, 0.22, 0.28, 0.16][s]; pts = []
    for k in range(18): u = k / 17; pts.append((px + math.cos(a) * (0.03 + lean * u * u), py + math.sin(a) * (0.03 + lean * u * u) * 0.7, 0.28 + h * u))
    tube(pts, 0.011, 0.005, stemm)
    for k in range(3, 18):
        ang = a + k * 2.4; up = 0.25 + 0.9 * (k / 17) ** 2; leaf(pts[k], (math.cos(ang), math.sin(ang), up), (0, 0, 1), 0.17 + 0.09 * R.random() - 0.05 * (k / 17), 0.085 + 0.03 * R.random(), R.choice(ficus), 0.28, 0.22, 0.72)
# a floor lamp in the right corner and an armchair's corner under it
lx, ly = 2.18, 1.30
lathe([(0.001, 0), (0.14, 0), (0.14, 0.02), (0.012, 0.03), (0.001, 0.03)], lx, ly, 0, black); tube([(lx, ly, 0.02), (lx, ly, 1.52)], 0.01, 0.01, brass)
shade = bpy.data.materials.new('shade'); shade.use_nodes = True; t = shade.node_tree; t.nodes.clear(); tr = t.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (0.82, 0.68, 0.5, 1); df = t.nodes.new('ShaderNodeBsdfDiffuse'); df.inputs[0].default_value = (0.75, 0.66, 0.54, 1); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = 0.45; ou = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(df.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], ou.inputs[0])
lathe([(0.20, 1.40), (0.14, 1.68)], lx, ly, 0, shade)
fab, t, b = mat('fabric', srgb('6e4a34'), 0.95); noise_bump(t, b, 220, 0.4, 2, 0.001)
box(0.78, 0.74, 0.24, 1.72, 0.92, 0.27, fab, 0.06, -0.35); [box(0.05, 0.05, 0.17, 1.72 + math.cos(-0.35) * a - math.sin(-0.35) * b, 0.92 + math.sin(-0.35) * a + math.cos(-0.35) * b, 0.085, walnut, 0.004, -0.35) for a in (-0.33, 0.33) for b in (-0.3, 0.3)]; box(0.78, 0.2, 0.62, 1.84, 1.25, 0.57, fab, 0.08, -0.35); box(0.16, 0.7, 0.36, 1.38, 1.05, 0.40, fab, 0.06, -0.35); box(0.16, 0.7, 0.36, 2.06, 0.80, 0.40, fab, 0.06, -0.35)
# a woven rug
rug, t, b = mat('rug', srgb('6f5f4a'), 1.0); noise_bump(t, b, 260, 0.8, 3, 0.004); rx, ry = 0.25, -1.15
bands = ['6f4a34', '8a7a5e', '39443c', '8a7a5e', '7a5a3a', '39443c', 'a08f70', '39443c', '7a5a3a', '8a7a5e', '39443c', '8a7a5e', '6f4a34']; widths = [0.16, 0.035, 0.09, 0.035, 0.2, 0.05, 0.36, 0.05, 0.2, 0.035, 0.09, 0.035, 0.16]
px0 = rx - 1.05
for c, w in zip(bands, [w / sum(widths) * 2.1 for w in widths]):
    m, t, b = mat('rug' + c, srgb(c), 1.0); noise_bump(t, b, 260, 0.8, 3, 0.004); box(w, 1.5, 0.012, px0 + w / 2, ry, 0.008, m); px0 += w
fringe, _, _ = mat('fringe', srgb('b5a88c'), 1.0)
for k in range(170): 
    for q in (-1, 1): box(0.006, 0.05 + R.random() * 0.02, 0.004, rx - 1.045 + k * 2.09 / 169, ry + q * 0.775, 0.004, fringe, 0, (R.random() - 0.5) * 0.3)

# --- light ----------------------------------------------------------------------------------------------------------------------
if EVENING:
    light('POINT', (lx, ly, 1.54), 34 if WHAT == 'title' else 26, (1.0, 0.62, 0.30), 0.05)
    light('AREA', ((WX0 + WX1) / 2, BACK + 0.3, (WZ0 + WZ1) / 2), 7, (0.35, 0.5, 1.0), WX1 - WX0, (-math.pi / 2, 0, 0), WZ1 - WZ0)
    light('AREA', (0.2, -2.0, 2.4), 3.5, (1.0, 0.72, 0.45), 1.2)
if DAY:
    light('AREA', ((WX0 + WX1) / 2, BACK + 0.3, (WZ0 + WZ1) / 2), 95, (0.86, 0.93, 1.0), WX1 - WX0, (-math.pi / 2, 0, 0), WZ1 - WZ0)
    light('AREA', (0.2, -2.0, 2.4), 10, (0.95, 0.97, 1.0), 1.6)
if WHAT in ('title', 'glow'):
    # the tank's own light: through its glass onto the floor and the walls near it (its lamp, a hand over the rim)
    e = 9 if WHAT == 'title' else 16
    light('AREA', (0, -0.26, 1.05), e, (0.86, 1.0, 0.80), 0.9, (math.pi / 2 * 0.86, 0, 0), 0.5)
    light('AREA', (0, 0.26, 1.42), e * 0.5, (0.9, 1.0, 0.92), 0.9, (-math.pi / 2 * 1.1, 0, 0), 0.16)
    for s in (-1, 1): light('AREA', (s * 0.5, 0, 1.05), e * 0.45, (0.86, 1.0, 0.82), 0.45, (math.pi / 2 * 0.9, 0, s * math.pi / 2), 0.5)

if EVENING: light('SUN', (0, 5, 5), 0.10, (0.45, 0.55, 1.0), 0.3, (math.radians(70), 0, math.radians(8)))
# --- camera and render ----------------------------------------------------------------------------------------------------------
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); C.objects.link(co); S.camera = co
S.render.engine = 'CYCLES'; cy = S.cycles; cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 7; cy.sample_clamp_indirect = 4
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type != 'CPU'
    cy.device = 'GPU'
except Exception as ex: print('CPU', ex)
S.view_settings.view_transform = 'Standard'; S.view_settings.exposure = -2   # room for the lamps above white: tools/room/pack.mjs puts it back
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True
bgn = next((n for n in S.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
if bgn: bgn.inputs[1].default_value = 0
if WHAT == 'title':
    # wider than the screen: the game shifts, sways and crops it (render/backdrop.js TITLE: the same place, look and width)
    co.location = (-1.06, -2.86, 1.18); target = Vector((0.0, 0.1, 0.86)); co.rotation_euler = (target - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.sensor_width = 36; cam.lens = 18 / math.tan(math.radians(96) / 2); S.render.resolution_x = WIDTH; S.render.resolution_y = int(WIDTH * 0.625)
    cam.dof.use_dof = True; cam.dof.focus_distance = 3.05; cam.dof.aperture_fstop = 1.0
else:
    co.location = (0, 0, 1.0); co.rotation_euler = (math.pi / 2, 0, 0); cam.type = 'PANO'
    try: cam.panorama_type = 'EQUIRECTANGULAR'
    except Exception: cam.cycles.panorama_type = 'EQUIRECTANGULAR'
    S.render.resolution_x = WIDTH; S.render.resolution_y = WIDTH // 2
S.render.resolution_percentage = 100; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_depth = '16'; S.render.filepath = os.path.join(OUT, WHAT + '.png')
bpy.ops.render.render(write_still=True); print('DONE', WHAT)
