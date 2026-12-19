# Passo do Blender de preparar.mjs: FBX da Mixamo (com pele, T-pose) -> GLB na escala do jogo.
# Corrige pesos (pulso, ombro, virilha, dedos, 4 ossos por vértice), material, altura e chão.
# blender -b --factory-startup -P preparar.py -- <in.fbx> <out.glb> [out.blend]
import bpy, sys
import numpy as np

src, dst, *resto = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
cena = bpy.context.scene
arms = [o for o in cena.objects if o.type == 'ARMATURE']
malhas = [o for o in cena.objects if o.type == 'MESH']
if len(arms) != 1 or not malhas:
    sys.exit('ERRO: o FBX precisa ter 1 esqueleto e a malha (baixe na Mixamo "With Skin", T-pose)')
arm = arms[0]
if arm.animation_data: arm.animation_data_clear()
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
if len(malhas) > 1:
    bpy.ops.object.select_all(action='DESELECT')
    for m in malhas: m.select_set(True)
    bpy.context.view_layer.objects.active = malhas[0]
    bpy.ops.object.join()
o = [x for x in cena.objects if x.type == 'MESH'][0]
me = o.data

# ---- Escala: altura 1,0 (o jogo multiplica por 1,8), pés no chão, transformações aplicadas ----
bpy.context.view_layer.update()
z = [(o.matrix_world @ v.co).z for v in me.vertices]
k = 1 / (max(z) - min(z))
for ob in ([arm] if o.parent == arm else [arm, o]):
    ob.scale = [a * k for a in ob.scale]
    ob.location = [a * k for a in ob.location]
    ob.location.z -= min(z) * k
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ---- Pesos em matriz (vértice x osso) ----
nome = lambda b: b.split(':')[-1]
ossos = [b.name for b in arm.data.bones]
J = {nome(n): i for i, n in enumerate(ossos)}
P = {nome(b.name): np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}
nv = len(me.vertices)
co = np.array([o.matrix_world @ v.co for v in me.vertices])
W = np.zeros((nv, len(ossos)))
grupo = {g.index: J[nome(g.name)] for g in o.vertex_groups if nome(g.name) in J}
for v in me.vertices:
    for g in v.groups:
        if g.group in grupo: W[v.index, grupo[g.group]] = g.weight
# Costuras: pontos duplicados no mesmo lugar recebem sempre o mesmo peso, senão a pele abre ali.
_, solda = np.unique(np.round(co, 5), axis=0, return_inverse=True)
solda = solda.ravel(); ns = solda.max() + 1
quantos = np.bincount(solda, minlength=ns).astype(float)
def junta(W):
    A = np.zeros((ns, W.shape[1])); np.add.at(A, solda, W)
    return A / quantos[:, None]
E = solda[np.array([e.vertices[:] for e in me.edges])]
E = np.unique(np.sort(E[E[:, 0] != E[:, 1]], 1), axis=0)
grau = np.maximum(np.bincount(E.ravel(), minlength=ns), 1).astype(float)
W0 = W.copy()


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def filhos(n):
    r = [J[n]]
    def desce(b):
        for c in b.children: r.append(J[nome(c.name)]); desce(c)
    desce(arm.data.bones[ossos[J[n]]])
    return r


# 1) Ombro: tira o degrau da axila. Quadril, joelho e cotovelo ficam como a Mixamo fez: suavizar piora.
for lado, s in (('Left', 1), ('Right', -1)):
    m = (1 - suave(.05, .10, np.linalg.norm(co - P[lado + 'Arm'], axis=1))) * (s * co[:, 0] > -.03)
    U = junta(W); mu = junta(m[:, None])
    for _ in range(12):
        A = np.zeros_like(U)
        np.add.at(A, E[:, 0], U[E[:, 1]]); np.add.at(A, E[:, 1], U[E[:, 0]])
        U += .5 * mu * (A / grau[:, None] - U)
    W = np.where(m[:, None] > 0, U[solda], W)
# 2) Pulso: transição larga, entrando no antebraço (a da Mixamo tem 4 cm e estrangula quando a mão gira).
for lado, s in (('Left', 1), ('Right', -1)):
    a, b = P[lado + 'ForeArm'], P[lado + 'Hand']
    d = (b - a) / np.linalg.norm(b - a)
    t = (co - b) @ d
    raio = np.linalg.norm(co - b - np.outer(t, d), axis=1)
    m = (s * co[:, 0] > 0) & (t > -.061) & (t < .022) & (raio < .05)
    mao, ante = filhos(lado + 'Hand'), J[lado + 'ForeArm']
    soma = W[:, mao].sum(1); tot = soma + W[:, ante]; g = suave(-.0472, .0139, t)
    q = np.where(soma > 1e-6, g * tot / np.maximum(soma, 1e-6), 0)
    W[np.ix_(m, mao)] *= q[m][:, None]
    W[m, J[lado + 'Hand']] += np.where(soma[m] > 1e-6, 0, g[m] * tot[m])
    W[m, ante] = tot[m] * (1 - g[m])
# 3) Virilha e costas: um lado não puxa a pele do outro.
for lado, s in (('Left', 1), ('Right', -1)):
    perna = filhos(lado + 'UpLeg'); outra = J[('Right' if s > 0 else 'Left') + 'UpLeg']
    f = 1 - suave(.02, .055, -s * co[:, 0])
    perdido = W[:, perna].sum(1) * (1 - f)
    W[:, perna] *= f[:, None]
    alto = co[:, 2] > P['Hips'][2] - .11
    W[alto, J['Hips']] += perdido[alto]; W[~alto, outra] += perdido[~alto]
    W[np.ix_(s * co[:, 0] < -.03, [i for n, i in J.items() if n.startswith(lado) and i not in perna])] = 0
# 4) Dedos: da 2ª falange para fora, cada vértice segue um dedo só.
for lado in ('Left', 'Right'):
    D = [[J[f'{lado}Hand{d}{i}'] for i in (1, 2, 3, 4) if f'{lado}Hand{d}{i}' in J] for d in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')]
    if not all(D): continue
    vence = np.stack([W[:, x].sum(1) for x in D], 1).argmax(1)
    ponta = np.stack([W[:, x[1:]].sum(1) for x in D], 1).max(1) > .35
    for i, x in enumerate(D):
        m = np.where(ponta & (vence != i))[0]
        w = W[np.ix_(m, x)].sum(1); W[np.ix_(m, x)] = 0
        for v, a in zip(m, w): W[v, D[vence[v]][0]] += a
# 5) No máximo 4 ossos por vértice, soma 1. Vértice sem peso copia o vizinho mais perto.
W = junta(W)[solda]
W[W < .004] = 0
ordem = np.argsort(W, 1)
np.put_along_axis(W, ordem[:, :-4], 0, 1)
vazio = np.where(W.sum(1) < 1e-6)[0]; cheio = np.where(W.sum(1) >= 1e-6)[0]
for v in vazio: W[v] = W[cheio[np.linalg.norm(co[cheio] - co[v], axis=1).argmin()]]
W /= W.sum(1, keepdims=True)
print('PREPARAR pesos alterados em', int((np.abs(W - W0).max(1) > .02).sum()), 'de', nv, 'vértices; sem peso:', len(vazio))
o.vertex_groups.clear()
for i, n in enumerate(ossos):
    g = o.vertex_groups.new(name=n)
    for v in np.where(W[:, i] > 0)[0]: g.add([int(v)], float(W[v, i]), 'REPLACE')

# ---- Material: opaco, sem metal. O FBX da Mixamo chega metálico e semitransparente. ----
for slot in o.material_slots:
    mt = slot.material
    if not mt or not mt.node_tree: continue
    p = next((n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    cor = p and p.inputs['Base Color'].links and p.inputs['Base Color'].links[0].from_node
    im = cor.image if cor and cor.type == 'TEX_IMAGE' else next((n.image for n in mt.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    if not im: print('PREPARAR AVISO: material sem textura de cor:', mt.name); continue
    rel = next((n for n in mt.node_tree.nodes if n.type == 'NORMAL_MAP'), None)
    rel = rel and rel.inputs['Color'].links and rel.inputs['Color'].links[0].from_node
    rel = rel.image if rel and rel.type == 'TEX_IMAGE' else None
    novo = bpy.data.materials.new(mt.name + '_jogo'); novo.use_nodes = True
    nt = novo.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im
    nt.links.new(t.outputs['Color'], p.inputs['Base Color'])
    if rel:  # mapa de relevo
        rel.colorspace_settings.name = 'Non-Color'
        tr = nt.nodes.new('ShaderNodeTexImage'); tr.image = rel
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tr.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    p.inputs['Metallic'].default_value = 0; p.inputs['Roughness'].default_value = .78; p.inputs['Specular IOR Level'].default_value = 0
    slot.material = novo
bpy.data.orphans_purge(do_recursive=True)
if resto: bpy.ops.wm.save_as_mainfile(filepath=resto[0])
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animations=False, export_skins=True,
                          export_yup=True, export_apply=False, export_image_format='AUTO')
