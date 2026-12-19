# Boneco mestre: desfaz o giro das mãos (palma para o chão), distribuindo a torção pelo antebraço.
# Limites COTOVELO e PULSO medidos no boneco mestre (envergadura 1,0): confira-os em outro corpo.
# blender -b --factory-startup -P destorcer.py -- <in.fbx> <out.fbx> <pasta dos renders>
import bpy, sys, math, os
from mathutils import Vector, Matrix
src, dst, out = sys.argv[sys.argv.index('--') + 1:][:3]
COTOVELO, PULSO = 0.255, 0.375          # |x| na malha original (envergadura 1,0)
ALTURA = 1.80


def carregar(p):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=p)
    return [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]


def giro(V, s, e=1.0):
    """Inclinação da linha dos 4 dedos em relação ao chão (graus)."""
    P = [v for v in V if .445 * e < v.x * s < .475 * e and v.z > .6 * e]
    my = sum(v.y for v in P) / len(P); mz = sum(v.z for v in P) / len(P)
    syy = sum((v.y - my) ** 2 for v in P); szz = sum((v.z - mz) ** 2 for v in P)
    syz = sum((v.y - my) * (v.z - mz) for v in P)
    return .5 * math.degrees(math.atan2(2 * syz, syy - szz))


def centro(V, s, x, h=.006):
    P = [v for v in V if abs(v.x * s - x) < h and v.z > .6]
    return Vector((s * x, (min(v.y for v in P) + max(v.y for v in P)) / 2, (min(v.z for v in P) + max(v.z for v in P)) / 2))


def secoes(V, s, e=1.0):
    r = []
    for k in range(12):
        x = (.25 + k * .0125) * e
        P = [v for v in V if abs(v.x * s - x) < .005 * e and v.z > .6 * e]
        c = sum(P, Vector()) / len(P)
        r.append(sum(math.hypot(v.y - c.y, v.z - c.z) for v in P) / len(P) / e)
    return r


def render(o, tag, e):
    s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'
    s.display.shading.light = 'STUDIO'; s.display.shading.show_cavity = True; s.display.shading.color_type = 'SINGLE'
    w = bpy.data.worlds.new('w'); w.color = (.8, .8, .8); s.world = w
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam
    cd.type = 'ORTHO'; cd.clip_start = .001; cd.clip_end = 50
    for n, alvo, d, esc, res in (('frente', (.37, 0, .79), (0, -1, 0), .32, (800, 400)), ('cima', (.37, 0, .79), (0, 0, 1), .32, (800, 400)),
                                 ('corpo', (0, 0, .49), (0, -1, 0), 1.1, (700, 700))):
        d = Vector(d); cam.location = Vector(alvo) * e + d * 5
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cd.ortho_scale = esc * e
        s.render.resolution_x, s.render.resolution_y = res
        s.render.filepath = os.path.join(out, f'{tag}_{n}.png'); bpy.ops.render.render(write_still=True)


o = carregar(src)
V = [o.matrix_world @ v.co for v in o.data.vertices]
sec0 = {s: secoes(V, s) for s in (1, -1)}
render(o, 'antes', 1.0)
novo = [v.copy() for v in V]
for s in (1, -1):
    g = giro(V, s); a, b = centro(V, s, COTOVELO), centro(V, s, PULSO); eixo = (b - a).normalized()
    melhor = None
    for sinal in (1, -1):                # o sentido certo é o que zera a inclinação
        t = [v.copy() for v in V]
        for i, v in enumerate(V):
            if v.x * s <= COTOVELO or v.z < .6: continue
            k = min(1.0, (v.x * s - COTOVELO) / (PULSO - COTOVELO)); k = k * k * (3 - 2 * k)
            t[i] = a + Matrix.Rotation(math.radians(sinal * g * k), 3, eixo) @ (v - a)
        r = abs(giro(t, s))
        if melhor is None or r < melhor[0]: melhor = (r, t)
    for i, v in enumerate(V):
        if v.x * s > COTOVELO and v.z > .6: novo[i] = melhor[1][i]
    print(f'GIRO lado {s:+d}: antes {g:.1f} depois {giro(novo, s):.1f}')

mn = min(v.z for v in novo); e = ALTURA / (max(v.z for v in novo) - mn)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
o.parent = None; o.matrix_world = Matrix.Identity(4)
if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
for v, p in zip(o.data.vertices, novo): v.co = (p - Vector((0, 0, mn))) * e
o.data.update(); bpy.ops.object.shade_smooth()
o.name = o.data.name = 'boneco_mestre'
bpy.ops.export_scene.fbx(filepath=dst, use_selection=True, object_types={'MESH'}, path_mode='COPY', embed_textures=True,
                         apply_scale_options='FBX_SCALE_ALL', bake_anim=False, mesh_smooth_type='OFF')

# relê o arquivo exportado: é ele que vai para a Mixamo
o = carregar(dst); bpy.context.view_layer.update()
V = [o.matrix_world @ v.co for v in o.data.vertices]
print('FINAL verts', len(V), 'faces', len(o.data.polygons), 'altura %.3f' % (max(v.z for v in V) - min(v.z for v in V)),
      'envergadura %.3f' % (max(v.x for v in V) - min(v.x for v in V)), 'uv', len(o.data.uv_layers),
      'imagens', [(i.name, tuple(i.size), bool(i.packed_file)) for i in bpy.data.images])
for s in (1, -1):
    n = secoes(V, s, e)
    print(f'FINAL lado {s:+d}: giro {giro(V, s, e):.1f} | espessura do antebraço depois/antes', ' '.join('%.2f' % (y / x) for x, y in zip(sec0[s], n)))
render(o, 'depois', e)
