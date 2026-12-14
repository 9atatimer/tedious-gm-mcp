# Blockout of the mimic ambush laid out from the Foundry battlemap screenshot:
# round tower, ring corridor round the vault, false door on the vault wall at north,
# party where its tokens stood, camera where Falcon and Hastos stood, looking west.
# Map: tower centre at pixel (785, 775), about 56 px per metre (a 5 ft token is about 85 px).
# usage: blender -b -P blockout_from_map.py -- <out_dir> [width height]
import bpy, math, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
W, H = (int(argv[1]), int(argv[2])) if len(argv) >= 3 else (1024, 576)
os.makedirs(OUT, exist_ok=True)

PX_PER_M, CX, CY = 56.0, 785, 775
def m(px, py):
    """Map pixel -> world metres; north is +Y."""
    return Vector(((px - CX) / PX_PER_M, (CY - py) / PX_PER_M, 0))

VAULT_R = 6.3      # outer face of the vault wall
TOWER_R = 11.4     # inner face of the tower wall
CEIL = 3.0
WALL_T = 0.5

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def box(name, loc, size, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object; o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2); o.rotation_euler = (0, 0, rot_z)
    return o

def cyl(name, loc, radius, depth, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    bpy.context.object.name = name; return bpy.context.object

def cone(name, loc, r1, r2, depth):
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r1, radius2=r2, depth=depth, location=loc)
    bpy.context.object.name = name; return bpy.context.object

def sphere(name, loc, radius):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=16, ring_count=8)
    bpy.context.object.name = name; return bpy.context.object

def ring_wall(name, r_face, outward, seg=120):
    """Wall whose inner corridor face is at r_face; outward=+1 grows away from the centre."""
    rc = r_face + outward * WALL_T / 2
    for i in range(seg):
        a = 2 * math.pi * (i + 0.5) / seg
        p = Vector((rc * math.cos(a), rc * math.sin(a), CEIL / 2))
        box(f'{name}_{i}', p, (WALL_T, 2 * math.pi * rc / seg + 0.05, CEIL), rot_z=a)

# floor, ceiling, walls, beams
bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.object.name = 'floor'
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, CEIL)); bpy.context.object.name = 'ceiling'
ring_wall('vault_wall', VAULT_R, -1)
ring_wall('tower_wall', TOWER_R, +1)
for k in range(16):  # radial ceiling beams across the corridor: a strong scale cue
    a = 2 * math.pi * k / 16
    r = (VAULT_R + TOWER_R) / 2
    box(f'beam_{k}', (r * math.cos(a), r * math.sin(a), CEIL - 0.12), (TOWER_R - VAULT_R, 0.25, 0.25), rot_z=a)

# the false door (door mimic) and its lintel (second mimic) on the vault wall
door_c = m(760, 415)
a_door = math.atan2(door_c.y, door_c.x)
n = Vector((math.cos(a_door), math.sin(a_door), 0))       # out of the vault wall, into the corridor
t = Vector((-n.y, n.x, 0))
wp = n * VAULT_R
def at(off_out, off_along, z):
    q = wp + n * off_out + t * off_along
    return (q.x, q.y, z)
yaw = a_door - math.pi / 2
box('door', at(0.06, 0, 1.05), (1.2, 0.16, 2.1), rot_z=yaw)
for s in (-1, 1):
    box(f'jamb_{s}', at(0.1, 0.72 * s, 1.15), (0.26, 0.3, 2.3), rot_z=yaw)
box('lintel', at(0.18, 0, 2.45), (1.9, 0.45, 0.4), rot_z=yaw)
for k, (dx, drop, reach) in enumerate(((-0.65, 0.6, 0.9), (-0.2, 0.85, 1.3), (0.25, 0.55, 1.1), (0.7, 0.75, 0.9))):
    for j in range(5):
        tt = j / 4
        q = wp + t * dx + n * (0.35 + reach * tt)
        sphere(f'pod_{k}_{j}', (q.x, q.y, 2.35 - drop * math.sin(tt * math.pi * 0.6)), 0.13 - 0.018 * j)
door_floor = Vector(at(0, 0, 0))

# mannequins on their tokens, each facing the door
def figure(name, pos, height=1.8, robe=False, crouch=0.0):
    face = door_floor - pos; face.z = 0; face.normalize()
    rv = Vector((face.y, -face.x, 0))
    h = height * (1 - crouch * 0.35)
    lean = face * (-0.15 * (crouch + 0.3))
    if robe:
        cone(f'{name}_robe', pos + Vector((0, 0, h * 0.3)), 0.38, 0.2, h * 0.6)
    else:
        for s in (-1, 1):
            cyl(f'{name}_leg{s}', pos + rv * (0.12 * s) + Vector((0, 0, h * 0.25)), 0.08, h * 0.5)
    torso = pos + lean + Vector((0, 0, h * 0.68))
    cyl(f'{name}_torso', torso, 0.2, h * 0.36)
    sphere(f'{name}_head', pos + lean * 1.5 + Vector((0, 0, h * 0.93)), 0.12)
    sphere(f'{name}_nose', pos + lean * 1.5 + face * 0.12 + Vector((0, 0, h * 0.93)), 0.04)
    return face, rv, torso

def limb(name, a, b, radius=0.05):
    d = b - a
    o = cyl(name, (a + b) / 2, radius, d.length)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())

def facing_disc(name, loc, radius, face):
    cyl(name, loc, radius, 0.06, rot=(math.pi / 2, 0, math.atan2(-face.x, face.y)))

# Jaxxon: fighter with a big shield
f, rv, tor = figure('jaxxon', m(676, 340), 1.85)
facing_disc('jaxxon_shield', tor + f * 0.35 - rv * 0.1 - Vector((0, 0, 0.1)), 0.5, f)
# Barton: fighter, sword raised
f, rv, tor = figure('barton', m(755, 265), 1.85)
limb('barton_sword', tor + f * 0.2 + rv * 0.3 + Vector((0, 0, 0.2)), tor + f * 0.45 + rv * 0.45 + Vector((0, 0, 0.95)), 0.025)
# Chip: thief, crouched, daggers out
f, rv, tor = figure('chip', m(830, 340), 1.7, crouch=0.7)
limb('chip_dagger_l', tor - rv * 0.25 + f * 0.2, tor - rv * 0.3 + f * 0.55, 0.02)
limb('chip_dagger_r', tor + rv * 0.25 + f * 0.2, tor + rv * 0.35 + f * 0.5 - Vector((0, 0, 0.1)), 0.02)
# Tredder: priest, holy symbol held high
f, rv, tor = figure('tredder', m(830, 185), 1.75, robe=True)
limb('tredder_arm', tor + rv * 0.2 + Vector((0, 0, 0.12)), tor + f * 0.45 + rv * 0.25 + Vector((0, 0, 0.55)), 0.05)
facing_disc('tredder_symbol', tor + f * 0.5 + rv * 0.25 + Vector((0, 0, 0.62)), 0.1, f)

# camera: eye level where Hastos and Falcon stood, looking west at the party and the door
cam_pos = m(1024, 262) + Vector((0, 0, 1.6))
# aim halfway between Tredder (the northernmost figure) and the door, so both are in frame
def unit(p):
    d = p - cam_pos; d.z = 0; return d.normalized()
mid = (unit(m(830, 185)) + unit(door_floor)).normalized()   # average direction, no angle wrap
target = cam_pos + mid * 5 - Vector((0, 0, 0.3))
bpy.ops.object.camera_add(location=cam_pos)
cam = bpy.context.object; cam.name = 'ShotCamera'
cam.data.lens = 24; cam.data.clip_end = 40
cam.rotation_mode = 'QUATERNION'
cam.rotation_quaternion = (target - cam_pos).to_track_quat('-Z', 'Y')

# top-down plan camera above the action
bpy.ops.object.camera_add(location=(0, 6, 30))
plan = bpy.context.object; plan.name = 'PlanCamera'
plan.data.type = 'ORTHO'; plan.data.ortho_scale = 26; plan.rotation_euler = (0, 0, 0)

scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'SINGLE'
scene.display.shading.show_cavity = True

# plan (ceiling and beams hidden)
for o in scene.objects:
    if o.name == 'ceiling' or o.name.startswith('beam_'):
        o.hide_render = True
scene.camera = plan
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.filepath = os.path.join(OUT, 'plan.png')
bpy.ops.render.render(write_still=True)
for o in scene.objects:
    o.hide_render = False

# shot
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = W, H
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'mimic-ambush-map.blend'))
scene.render.filepath = os.path.join(OUT, 'clay.png')
bpy.ops.render.render(write_still=True)
print('BLOCKOUT DONE', OUT)
