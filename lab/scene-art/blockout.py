# Blender blockout for the mimic ambush: curved 3 m corridor, door + lintel mimics,
# four mannequins facing the door, eye-level camera. Renders a clay preview and a depth map.
# usage: blender -b -P blockout.py -- <out_dir> [width height]
import bpy, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
W, H = (int(argv[1]), int(argv[2])) if len(argv) >= 3 else (1024, 576)
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

R = 4.5          # round tower: centreline radius of the ring corridor (vault wall inside, tower wall outside)
K = 7.0 / R      # placements below are written as arc angles at the old 7 m radius; K keeps their distances
HW = 1.5         # half-width: 3 m corridor
CEIL = 3.0       # ceiling height
END = 1.4        # radians along the arc where the door wall stands (~6.3 m)

def arc(theta, r):
    """Point on a circle about (R,0): theta=0, r=R is the origin, heading +Y, bending right."""
    a = theta * K
    return Vector((R - r * math.cos(a), r * math.sin(a), 0))

def tangent_yaw(theta):
    # heading of the corridor at theta, as a Z rotation for an object whose front is +Y
    return -theta * K

def box(name, loc, size, rot_z=0.0, rot_x=0.0):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    o.rotation_euler = (rot_x, 0, rot_z)
    return o

def cyl(name, loc, radius, depth, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    return o

def cone(name, loc, r1, r2, depth, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    bpy.context.object.name = name
    return bpy.context.object

def sphere(name, loc, radius):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=16, ring_count=8)
    bpy.context.object.name = name
    return bpy.context.object

# --- corridor ---------------------------------------------------------------
bpy.ops.mesh.primitive_plane_add(size=40, location=(R, 0, 0)); bpy.context.object.name = 'floor'
bpy.ops.mesh.primitive_plane_add(size=40, location=(R, 0, CEIL)); bpy.context.object.name = 'ceiling'

seg = 96
t0, t1 = -0.6, -0.6 + 2 * math.pi / K   # walls go all the way round
for i in range(seg):
    a = t0 + (t1 - t0) * i / seg
    b = t0 + (t1 - t0) * (i + 1) / seg
    mid = (a + b) / 2
    for side, r in (('outer', R + HW + 0.15), ('inner', R - HW - 0.15)):
        p = arc(mid, r)
        length = r * (b - a) * K + 0.05
        box(f'wall_{side}_{i}', (p.x, p.y, CEIL / 2), (0.3, length, CEIL), rot_z=tangent_yaw(mid))
    # ceiling beams every few segments: strong scale cue
    if i % 8 == 3:
        p = arc(mid, R)
        box(f'beam_{i}', (p.x, p.y, CEIL - 0.12), (2 * HW + 0.3, 0.25, 0.25), rot_z=tangent_yaw(mid))

# door mimic in the OUTER (left) wall, so the party turns to face it and the camera,
# looking down the corridor, sees them side-on while the bend recedes behind them.
TD = 0.45
wallp = arc(TD, R - HW)                                  # door on the VAULT (inner) wall
inward = (wallp - Vector((R, 0, 0))).normalized()        # out of the vault wall, into the corridor
along = Vector((inward.y, -inward.x, 0))                 # along the wall
yaw = math.atan2(-inward.x, inward.y)
def at(off_in, off_along, z):
    q = wallp + inward * off_in + along * off_along
    return (q.x, q.y, z)
box('door', at(0.06, 0, 1.05), (1.0, 0.16, 2.1), rot_z=yaw)
for s_ in (-1, 1):
    box(f'jamb_{s_}', at(0.1, 0.62 * s_, 1.15), (0.24, 0.3, 2.3), rot_z=yaw)
box('lintel', at(0.18, 0, 2.45), (1.6, 0.45, 0.4), rot_z=yaw)
for k, (dx, drop, reach) in enumerate(((-0.55, 0.6, 0.9), (-0.15, 0.85, 1.25), (0.25, 0.55, 1.05), (0.6, 0.75, 0.85))):
    for j in range(5):
        t = j / 4
        q = wallp + along * dx + inward * (0.35 + reach * t)
        sphere(f'pod_{k}_{j}', (q.x, q.y, 2.35 - drop * math.sin(t * math.pi * 0.6)), 0.13 - 0.018 * j)
door_c = Vector(at(0, 0, 0))

# --- mannequins: each faces the door, recoiling ------------------------------
def figure(name, theta, r, height=1.8, robe=False, crouch=0.0, turn=0.0):
    base = arc(theta, r)
    face = (door_c - base); face.z = 0; face.normalize()
    face.rotate(__import__('mathutils').Matrix.Rotation(turn, 3, 'Z'))
    rightv = Vector((face.y, -face.x, 0))
    h = height * (1 - crouch * 0.35)
    lean = face * (-0.15 * (crouch + 0.3))
    if robe:
        cone(f'{name}_robe', base + Vector((0, 0, h * 0.3)), 0.38, 0.2, h * 0.6)
    else:
        for s_ in (-1, 1):
            cyl(f'{name}_leg{s_}', base + rightv * (0.12 * s_) + Vector((0, 0, h * 0.25)), 0.08, h * 0.5)
    torso = base + lean + Vector((0, 0, h * 0.68))
    cyl(f'{name}_torso', torso, 0.2, h * 0.36)
    sphere(f'{name}_head', base + lean * 1.5 + Vector((0, 0, h * 0.93)), 0.12)
    sphere(f'{name}_nose', base + lean * 1.5 + face * 0.12 + Vector((0, 0, h * 0.93)), 0.04)   # shows facing
    return base, face, rightv, h, torso

def limb(name, a_, b_, radius=0.05):
    d = b_ - a_
    o = cyl(name, (a_ + b_) / 2, radius, d.length)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return o

# nearest the door: warrior, shield up, sword raised
b_, f, rv, h, t = figure('warrior', 0.5, R + 0.3, 1.85)
cyl('shield', t + f * 0.35 - rv * 0.15, 0.32, 0.06, rot=(math.pi / 2, 0, math.atan2(-f.x, f.y)))
limb('sword', t + f * 0.2 + rv * 0.3 + Vector((0, 0, 0.2)), t + f * 0.4 + rv * 0.45 + Vector((0, 0, 0.95)), 0.025)
# thief: crouched low, nearer the camera, daggers out
b_, f, rv, h, t = figure('thief', 0.37, R - 0.25, 1.7, crouch=0.7)
limb('dagger_l', t - rv * 0.25 + f * 0.2, t - rv * 0.3 + f * 0.55, 0.02)
limb('dagger_r', t + rv * 0.25 + f * 0.2, t + rv * 0.35 + f * 0.5 - Vector((0, 0, 0.1)), 0.02)
# wizard: further down the corridor, staff planted
b_, f, rv, h, t = figure('wizard', 0.62, R - 0.55, 1.8, robe=True, crouch=0.2)
limb('staff', b_ - rv * 0.35 + f * 0.15, b_ - rv * 0.4 + f * 0.3 + Vector((0, 0, 2.0)), 0.03)
# priest: back against the inner wall, holy symbol held high
b_, f, rv, h, t = figure('priest', 0.32, R + 0.7, 1.75, robe=True)
limb('priest_arm', t + rv * 0.2 + Vector((0, 0, 0.12)), t + f * 0.45 + rv * 0.25 + Vector((0, 0, 0.55)), 0.05)
cyl('holy_symbol', t + f * 0.5 + rv * 0.25 + Vector((0, 0, 0.62)), 0.1, 0.03, rot=(math.pi / 2, 0, math.atan2(-f.x, f.y)))

# --- camera: eye level, back down the corridor, looking along the bend --------
cam_pos = arc(1.15, R + 1.3) + Vector((0, 0, 1.6))
target = arc(0.38, R - 0.5) + Vector((0, 0, 1.35))
bpy.ops.object.camera_add(location=cam_pos)
cam = bpy.context.object
cam.data.lens = 24
cam.data.clip_end = 30
cam.rotation_mode = 'QUATERNION'
cam.rotation_quaternion = (target - cam_pos).to_track_quat('-Z', 'Y')
scene.camera = cam

scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = 100

# --- plan view: orthographic camera straight down, for talking about the layout
bpy.ops.object.camera_add(location=(arc(0.45, R).x, arc(0.45, R).y, 2.9))
plan = bpy.context.object
plan.name = 'PlanCamera'
plan.data.type = 'ORTHO'
plan.data.ortho_scale = 9
plan.rotation_euler = (0, 0, 0)
for o in scene.objects:
    if o.name == 'ceiling' or o.name.startswith('beam_'):
        o.hide_render = True
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'SINGLE'
scene.display.shading.show_cavity = True
scene.camera = plan
scene.render.resolution_x, scene.render.resolution_y = 1024, 1024
scene.render.filepath = os.path.join(OUT, 'plan.png')
bpy.ops.render.render(write_still=True)
for o in scene.objects:
    if o.name == 'ceiling' or o.name.startswith('beam_'):
        o.hide_render = False
scene.camera = cam
cam.name = 'ShotCamera'
scene.render.resolution_x, scene.render.resolution_y = W, H
# save the editable scene for the human before the depth materials go on
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'mimic-ambush.blend'))

# --- clay preview (workbench) ---------------------------------------------------
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'SINGLE'
scene.display.shading.show_cavity = True
scene.render.filepath = os.path.join(OUT, 'clay.png')
bpy.ops.render.render(write_still=True)

# --- depth map: near = white, far = black, via an emission material on everything
scene.render.engine = 'CYCLES'
scene.cycles.samples = 1
scene.cycles.device = 'CPU'
scene.view_settings.view_transform = 'Standard'
mat = bpy.data.materials.new('depth')
mat.use_nodes = True
nt = mat.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
camdata = nt.nodes.new('ShaderNodeCameraData')
mr = nt.nodes.new('ShaderNodeMapRange')
mr.inputs['From Min'].default_value = 1.0
mr.inputs['From Max'].default_value = 8.0
mr.inputs['To Min'].default_value = 1.0
mr.inputs['To Max'].default_value = 0.0
em = nt.nodes.new('ShaderNodeEmission')
out = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(camdata.outputs['View Z Depth'], mr.inputs['Value'])
nt.links.new(mr.outputs['Result'], em.inputs['Color'])
nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
for o in scene.objects:
    if o.type == 'MESH':
        o.data.materials.clear()
        o.data.materials.append(mat)
scene.render.filepath = os.path.join(OUT, 'depth.png')
bpy.ops.render.render(write_still=True)
print('BLOCKOUT DONE', OUT)
