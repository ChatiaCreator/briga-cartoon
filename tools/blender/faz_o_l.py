# Lula's super "FAZ O L!" as a Mixamo-rig animation built in Blender: he winds up, raises the right
# hand to face height with the palm forward and makes the L (index finger up, thumb out to the
# side, the other fingers closed), holds it with a little pump, and goes back to his guard.
# Output: tools/mixamo/in/Faz_o_L.fbx, converted like any Mixamo clip (tools/mixamo/convert.cjs).
# Run: blender -b --factory-startup -P tools/blender/faz_o_l.py
#
# The rig comes from a Mixamo clip ("Fight Idle", its first frame is the base guard). Each key
# pose aims bones at directions in the character's own frame (forward, up, his right), so the
# script does not depend on how the importer turned the armature.
import bpy, math, os
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.normpath(os.path.join(HERE, '..', 'mixamo', 'in'))
SRC = os.path.join(IN, 'Idle.fbx')  # a relaxed standing idle, square to the front
OUT = os.path.join(IN, 'Faz_o_L.fbx')
FPS = 30

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
scene = bpy.context.scene
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
src_act = arm.animation_data.action
scene.frame_set(int(src_act.frame_range[0]))
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
P = arm.pose.bones
B = lambda n: P['mixamorig:' + n]
for pb in P:
    if pb.rotation_mode != 'QUATERNION':
        q = pb.rotation_euler.to_quaternion()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = q
base = {pb.name: (pb.location.copy(), pb.rotation_quaternion.copy()) for pb in P}
arm.animation_data.action = None
for pb in P:
    pb.location, pb.rotation_quaternion = base[pb.name][0].copy(), base[pb.name][1].copy()
bpy.context.view_layer.update()

# Character frame in armature space, from the rest pose (standing straight, not the guard,
# whose feet are one in front of the other): up (hips to head), his right, forward.
rest = lambda n: arm.data.bones['mixamorig:' + n].head_local.copy()
UP = (rest('Head') - rest('Hips')).normalized()
RIGHT = rest('RightUpLeg') - rest('LeftUpLeg')
RIGHT = (RIGHT - UP * RIGHT.dot(UP)).normalized()
FWD = UP.cross(RIGHT).normalized()
if (rest('Head') + FWD * 0.1 - rest('Neck')).length < (rest('Head') - rest('Neck')).length - 0.5:
    pass
# The game turns him to face the camera while he makes the L (poses.js): the gesture is built
# square to the front, hand in front of the chest and face.
FRAME = [RIGHT, UP, FWD]
# Hand and fingers use the body's own front (the side the game turns to the camera), not the chest.
DR = lambda r=0.0, u=0.0, f=0.0: (RIGHT * r + UP * u + FWD * f).normalized()
D = lambda r=0.0, u=0.0, f=0.0: (FRAME[0] * r + FRAME[1] * u + FRAME[2] * f).normalized()


def chest_frame():
    """Directions from the chest as posed now: his right (left to right shoulder), up, forward."""
    up = (B('Neck').head - B('Spine1').head).normalized()
    right = B('RightArm').head - B('LeftArm').head
    right = (right - up * right.dot(up)).normalized()
    fwd = up.cross(right).normalized()
    if fwd.dot(FWD) < 0:
        fwd = -fwd
    FRAME[:] = [right, up, fwd]


def reset():
    for pb in P:
        pb.location, pb.rotation_quaternion = base[pb.name][0].copy(), base[pb.name][1].copy()
    bpy.context.view_layer.update()


def aim(name, d):
    """Turn bone `name` (its Y axis, the direction it points) to direction d (armature space)."""
    pb = B(name)
    M = pb.matrix.copy()
    cur = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    rot = cur.rotation_difference(d)
    pb.matrix = Matrix.Translation(M.translation) @ (rot.to_matrix() @ M.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def roll(name, child, want):
    """Spin bone `name` around its own axis so its child joint sits towards direction `want`."""
    pb = B(name)
    M = pb.matrix.copy()
    axis = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    off = B(child).head - pb.head
    off = (off - axis * off.dot(axis)).normalized()
    w = (want - axis * want.dot(axis)).normalized()
    ang = off.angle(w)
    if off.cross(w).dot(axis) < 0:
        ang = -ang
    rot = Quaternion(axis, ang)
    pb.matrix = Matrix.Translation(M.translation) @ (rot.to_matrix() @ M.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def rotate(name, rotation):
    """Apply an armature-space rotation around the bone's head."""
    pb = B(name)
    matrix = pb.matrix.copy()
    pb.matrix = Matrix.Translation(matrix.translation) @ (rotation.to_matrix() @ matrix.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def spine(lean_back=0.0, twist=0.0, side_lean=0.0):
    """Spread the torso turn and lean across the spine."""
    r = Quaternion(FWD, side_lean / 3) @ Quaternion(RIGHT, lean_back / 3) @ Quaternion(UP, -twist / 3)
    for n in ('Spine', 'Spine1', 'Spine2'):
        rotate(n, r)


def look(lift=0.0, turn=0.0):
    for n in ('Neck', 'Head'):
        rotate(n, Quaternion(RIGHT, lift / 2) @ Quaternion(UP, turn / 2))


def finger(f, dirs):
    for k, d in enumerate(dirs, start=1):
        aim(f'RightHand{f}{k}', d)


def l_hand(lift=0.0, shoulder=0.0):
    """Right arm up with the hand at face height, palm forward, making the L."""
    rotate('RightShoulder', Quaternion(FWD, -shoulder))
    chest_frame()
    # Keep the wrist above the shoulder and outside the outline of the head.
    aim('RightArm', D(r=0.61, u=-0.12 + lift, f=0.78))
    aim('RightForeArm', D(r=0.04, u=1.0, f=0.13))
    aim('RightHand', DR(u=1.0))                             # wrist straight, hand upright
    roll('RightHand', 'RightHandThumb1', DR(r=-1.0, f=0.15))  # thumb side towards his left: palm to the viewer
    # Match the photo: upright index, thumb with a small arc, and uneven folded knuckles.
    finger('Index', [DR(u=1)] * 3)
    finger('Thumb', [DR(r=-0.86, u=0.13, f=0.25), DR(r=-1, u=0.11, f=0.08), DR(r=-1, u=-0.21, f=0.02)])
    for f, knuckle in (('Middle', 0.42), ('Ring', 0.31), ('Pinky', 0.20)):
        finger(f, [DR(u=knuckle, f=1), DR(u=-0.92, f=0.35), DR(u=-0.39, f=-1)])


def key(frame):
    fr = 1 + frame
    for pb in P:
        pb.keyframe_insert('rotation_quaternion', frame=fr)
        pb.keyframe_insert('location', frame=fr)


scene.render.fps, scene.render.fps_base = FPS, 1.0
# Guard, then the head leads before the shoulders and hands move.
reset(); key(0)
reset(); look(lift=0.045, turn=-0.11); key(4)
# Put a little weight behind the gesture and lower the right shoulder.
reset()
spine(lean_back=-0.13, twist=-0.20, side_lean=0.08)
look(lift=0.11, turn=-0.12)
chest_frame()
aim('RightArm', D(r=0.35, u=-1.0, f=-0.1))
aim('RightForeArm', D(r=0.12, u=-0.2, f=1.0))
key(8)
# Lead the hand with the elbow. This key keeps the lift from being one long glide.
reset()
spine(lean_back=0.15, twist=-0.01, side_lean=0.045)
look(lift=0.10, turn=-0.10)
chest_frame()
aim('RightArm', D(r=0.55, u=-0.37, f=0.81))
aim('RightForeArm', D(r=0.10, u=0.55, f=0.86))
key(13)
# The L is complete at frame 17, one frame before the wave (0.60 s).
reset(); spine(lean_back=0.30, twist=0.10); look(lift=0.06, turn=-0.075)
l_hand(shoulder=0.07); key(17); key(19)
if os.environ.get('FAZ_DEBUG'):
    c = B('Spine2').head
    for n in ('RightArm', 'RightForeArm', 'RightHand', 'Head', 'LeftHand'):
        v = B(n).head - c
        print('DEBUG', n, 'right %.2f up %.2f fwd %.2f' % (v.dot(FRAME[0]), v.dot(FRAME[1]), v.dot(FRAME[2])))
    print('DEBUG frame', [tuple(round(x, 2) for x in a) for a in FRAME], 'rest', [tuple(round(x, 2) for x in a) for a in (RIGHT, UP, FWD)])
# The wrist and fingers keep the shape while the chest and head settle.
reset(); spine(lean_back=0.26, twist=0.08, side_lean=-0.025); look(lift=0.035, turn=-0.055)
l_hand(shoulder=0.05); key(25)
reset(); spine(lean_back=0.28, twist=0.08, side_lean=-0.018); look(lift=0.025, turn=-0.04)
l_hand(lift=0.018, shoulder=0.05); key(38)
# Release the arm and fingers before the torso finishes turning to the guard.
reset(); spine(lean_back=0.14, twist=0.04); look(turn=-0.035)
chest_frame()
aim('RightArm', D(r=0.38, u=-0.63, f=0.68))
aim('RightForeArm', D(r=0.015, u=0.22, f=0.97))
key(45)
reset(); key(54)
scene.frame_start, scene.frame_end = 1, int(1 + 1.8 * FPS)
arm.animation_data.action.name = 'Faz_o_L'
bpy.data.actions.remove(src_act)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
bpy.ops.export_scene.fbx(filepath=OUT, use_selection=True, object_types={'ARMATURE'}, add_leaf_bones=False,
                         bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False,
                         bake_anim_simplify_factor=0.0)
print('wrote', OUT)
