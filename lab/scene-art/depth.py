# Render the clay preview and the depth map from a saved (hand-edited) blockout scene,
# through its ShotCamera. Does not modify the .blend.
# usage: blender -b <scene.blend> -P depth.py -- <out_dir> [width height]
import bpy, sys, os

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
W, H = (int(argv[1]), int(argv[2])) if len(argv) >= 3 else (1024, 576)
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
cam = bpy.data.objects.get('ShotCamera')
if cam is None:
    sys.exit('no object named ShotCamera in this scene')
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = 100

# clay preview (workbench)
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'SINGLE'
scene.display.shading.show_cavity = True
scene.render.filepath = os.path.join(OUT, 'clay.png')
bpy.ops.render.render(write_still=True)

# depth: near = white, far = black. An emission material keyed to camera distance,
# because Blender 5 moved the compositor node tree and this works in any version.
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
print('DEPTH DONE', OUT)
