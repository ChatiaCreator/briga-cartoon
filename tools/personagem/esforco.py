# Renderiza um modelo com esqueleto em 10 poses de esforço e mede a deformação da pele.
# blender -b --factory-startup -P esforco.py -- <modelo.fbx|.blend> <saida.png>
import bpy, sys, os, math, tempfile
import numpy as np
from mathutils import Vector, Matrix, Quaternion
src,out=sys.argv[sys.argv.index('--')+1:][:2]
if src.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=src)
s=bpy.context.scene
for o in list(s.objects):
    if o.type in('CAMERA','LIGHT'): bpy.data.objects.remove(o)
arm=[o for o in s.objects if o.type=='ARMATURE'][0]; ms=[o for o in s.objects if o.type=='MESH']; o=ms[0]
if arm.animation_data: arm.animation_data.action=None
nm=lambda b:b.split(':')[-1]
B={nm(b.name):b for b in arm.data.bones}
print('RIG ossos',len(B),'malhas',len(ms),'verts',len(o.data.vertices),'tris',len(o.data.polygons),'grupos',len(o.vertex_groups),'escala',tuple(round(x,4) for x in arm.scale),'imgs',len(bpy.data.images))
print('RIG dedos',sum(any(d in n for d in('Thumb','Index','Middle','Ring','Pinky')) for n in B),'prefixo',arm.data.bones[0].name)
W=[[(nm(o.vertex_groups[g.group].name),g.weight) for g in v.groups if g.weight>1e-4] for v in o.data.vertices]
som=[sum(w for _,w in x) for x in W]
print('PESO sem peso',sum(not x for x in W),'soma fora de 1',sum(abs(a-1)>.02 for a in som),'max influencias',max(map(len,W)))
Mw=arm.matrix_world
P={n:Mw@b.head_local for n,b in B.items()}; H=max((o.matrix_world@v.co).z for v in o.data.vertices)-min((o.matrix_world@v.co).z for v in o.data.vertices)
print('ALT',round(H,3))
for n in('Arm','ForeArm','Hand','HandIndex1','HandPinky1','HandThumb1','UpLeg','Leg','Foot','ToeBase'):
    l,r=P['Left'+n],P['Right'+n]; print('JUNTA',n.ljust(11),[round(x/H,3) for x in l],'assim %.4f'%((Vector((-r.x,r.y,r.z))-l).length/H))
for s_ in('Left','Right'):
    v=P[s_+'HandIndex1']-P[s_+'HandPinky1']; print('GIRO',s_,round(math.degrees(math.atan2(-v.z,abs(v.y))),1))
# vertices de um lado pesados no outro / dedos cruzados
co=[o.matrix_world@v.co for v in o.data.vertices]
print('CRUZADOS',sum(any((n.startswith('Left') and c.x<-.02*H) or (n.startswith('Right') and c.x>.02*H) for n,w in x if w>.05) for x,c in zip(W,co)))
D=('Thumb','Index','Middle','Ring','Pinky')
print('DEDOS misturados',sum(len({d for n,w in x if w>.15 for d in D if d in n})>1 for x in W),'de',sum(any(d in n for n,w in x if w>.15 for d in D) for x in W))
# poses: rotacoes em eixos do mundo (X=lateral, Y=frente-tras, Z=cima)
def gira(n,eixo,g):
    pb=arm.pose.bones[B[n].name]; bpy.context.view_layer.update()
    R=Matrix.Rotation(math.radians(g),4,eixo); M=arm.matrix_world@pb.matrix; h=M.translation.copy()
    pb.matrix=arm.matrix_world.inverted()@(Matrix.Translation(h)@R@Matrix.Translation(-h)@M); bpy.context.view_layer.update()
def zera():
    for pb in arm.pose.bones: pb.matrix_basis=Matrix.Identity(4)
X,Y,Z='X','Y','Z'
def punho(l):
    s_=1 if l=='Left' else -1
    for d in D[1:]:
        for k in'123': gira(f'{l}Hand{d}{k}','Y',s_*75)
    for k in'23': gira(f'{l}HandThumb{k}','Z',s_*45)
poses={
 'cotovelo 120':lambda:(gira('LeftForeArm',Z,-120),gira('RightForeArm',Z,120)),
 'pulso dobra 60':lambda:(gira('LeftHand',Y,60),gira('RightHand',Y,60)),
 'pulso giro 80':lambda:(gira('LeftHand',X,80),gira('RightHand',X,-80)),
 'braco p/ baixo 75':lambda:(gira('LeftArm',Y,75),gira('RightArm',Y,-75)),
 'braco p/ cima 70':lambda:(gira('LeftArm',Y,-70),gira('RightArm',Y,70)),
 'braco p/ frente 85':lambda:(gira('LeftArm',Z,-85),gira('RightArm',Z,85)),
 'chute 100':lambda:(gira('LeftUpLeg',X,-100),),
 'joelhada':lambda:(gira('LeftUpLeg',X,-110),gira('LeftLeg',X,120)),
 'chute lateral 80':lambda:(gira('LeftUpLeg',Y,-80),),
 'punho':lambda:(punho('Left'),punho('Right')),
}
CAM={'cotovelo 120':((.27,0,.8),(.3,-1,.9),.42),'pulso dobra 60':((.37,0,.78),(0,-1,.2),.3),'pulso giro 80':((.37,0,.78),(0,-1,.2),.3),'punho':((.44,0,.77),(.2,-1,-.35),.2),
 'braco p/ baixo 75':((0,0,.72),(0,-1,0),.6),'braco p/ cima 70':((0,0,.85),(0,-1,0),.75),'braco p/ frente 85':((0,-.1,.75),(-.5,-1,.35),.7)}
s.render.engine='BLENDER_WORKBENCH'; sh=s.display.shading; sh.light='STUDIO'; sh.color_type='SINGLE'; sh.show_cavity=True
w=bpy.data.worlds.new('w'); w.color=(.8,.8,.8); s.world=w
cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); s.collection.objects.link(cam); s.camera=cam; cd.type='ORTHO'; cd.clip_start=.001*H; cd.clip_end=100*H
R=420; s.render.resolution_x=s.render.resolution_y=R; arm.hide_render=True; ims=[]; tmp=tempfile.mkdtemp()
def vol():
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); m=e.to_mesh(); m.calc_loop_triangles(); c=[e.matrix_world@v.co for v in m.vertices]
    v=sum(c[t.vertices[0]].dot(c[t.vertices[1]].cross(c[t.vertices[2]])) for t in m.loop_triangles)/6; e.to_mesh_clear(); return v
me=o.data; me.calc_loop_triangles(); TR=np.array([t.vertices[:] for t in me.loop_triangles])
from collections import defaultdict
ed=defaultdict(list)
for i,t in enumerate(TR):
    for a,b in((0,1),(1,2),(2,0)): ed[tuple(sorted((int(t[a]),int(t[b]))))].append(i)
PR=np.array([x for x in ed.values() if len(x)==2])
def geo():
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); c=np.array([e.matrix_world@v.co for v in m.vertices]); e.to_mesh_clear()
    n=np.cross(c[TR[:,1]]-c[TR[:,0]],c[TR[:,2]]-c[TR[:,0]]); a=np.linalg.norm(n,axis=1); n=n/np.maximum(a,1e-12)[:,None]; return a,(n[PR[:,0]]*n[PR[:,1]]).sum(1)
def dist():
    a,d=geo(); r=a/A0; return 'esmagados(<30%%) %4d  esticados(>250%%) %4d  vincos novos(>75gr) %4d'%((r<.3).sum(),(r>2.5).sum(),((d<.26)&(D0>.5)).sum())
v0=vol(); A0,D0=geo()
for n,f in poses.items():
    zera(); f(); print('VOL',n.ljust(20),'%.3f'%(vol()/v0),dist())
    a,d,e=CAM.get(n,((0,0,.5),(.9,-1,.15),1.15)); d=Vector(d).normalized(); cam.location=Vector(a)*H+d*5*H; cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); cd.ortho_scale=e*H
    p=os.path.join(tmp,'x.png'); s.render.filepath=p; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(p,check_existing=False); px=np.empty(R*R*4,np.float32); im.pixels.foreach_get(px); ims.append(px.reshape(R,R,4)[::-1]); bpy.data.images.remove(im)
F=np.ones((2*R+4,5*R+16,4),np.float32)
for i,im in enumerate(ims): r,c=divmod(i,5); F[r*(R+4):r*(R+4)+R,c*(R+4):c*(R+4)+R]=im
im=bpy.data.images.new('f',F.shape[1],F.shape[0]); im.pixels.foreach_set(F[::-1].ravel()); im.filepath_raw=out; im.file_format='PNG'; im.save()
