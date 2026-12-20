# Passo do Blender de preparar.mjs: FBX da Mixamo (com pele, T-pose) -> GLB na escala do jogo.
# Corrige pesos (pulso, ombro, virilha, dedos, 4 ossos por vértice), material, altura e chão.
# blender -b --factory-startup -P preparar.py -- <in.fbx> <out.glb> [out.blend ou -] [malha original.glb]
import bpy, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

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

nome = lambda b: b.split(':')[-1]


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---- Dedos que a Mixamo não achou ----
# Com os dedos juntos ela entrega 2 ou 4 por mão. Aqui os quatro dedos longos são localizados na malha (quatro tubos
# ajustados aos vértices) e ganham os ossos; o polegar fica como veio. Os pesos entram no passo 0, mais abaixo.
LONGOS = ('Index', 'Middle', 'Ring', 'Pinky')
NO_DEDO = (0, .38, .715, 1)                                        # juntas ao longo do dedo, medidas no boneco mestre
RECUO = {'Index': 0, 'Middle': .004, 'Ring': .004, 'Pinky': -.001}  # nó do dedo em relação ao do indicador
criados = {}
tem = {nome(b.name): b.name for b in arm.data.bones}
for lado, s in (('Left', 1), ('Right', -1)):
    if all(f'{lado}Hand{d}{i}' in tem for d in LONGOS for i in (1, 2, 3, 4)): continue
    if f'{lado}HandIndex1' not in tem: sys.exit(f'ERRO: a mão {lado} veio sem nenhum dedo; refaça o rig com Standard Skeleton (65)')
    pos = lambda n: np.array(arm.matrix_world @ arm.data.bones[tem[n]].head_local)
    co = np.array([o.matrix_world @ v.co for v in me.vertices])
    polegar = {g.index for g in o.vertex_groups if nome(g.name).startswith(f'{lado}HandThumb')}
    do_polegar = np.array([sum(g.weight for g in v.groups if g.group in polegar) > .3 for v in me.vertices])
    x = co[:, 0] * s; ponta = x.max()
    no = min(pos(f'{lado}HandIndex1')[0] * s, ponta - .45 * (ponta - pos(f'{lado}Hand')[0] * s))
    # Cada dedo é um tubo: centro y = a + b(x - nó), z = c + d(x - nó), raio comum. Busca os 4 tubos que melhor
    # explicam os vértices, da frente (indicador) para trás (mindinho).
    sel = np.where((x > no + .3 * (ponta - no)) & ~do_polegar)[0]
    dx, y, z = x[sel] - no, co[sel, 1], co[sel, 2]
    largura = y.max() - y.min()
    def custo(p):
        a, b, c, d = p[:4, None], p[4:8, None], p[8:12, None], p[12:16, None]
        r = np.hypot(y - a - b * dx, z - c - d * dx)
        erro = np.minimum(np.abs(r - p[16]).min(0), .004).mean()
        vao = np.diff(p[:4] + p[4:8] * dx.max())                      # dedos na ordem e sem se cruzar
        return erro + .5 * np.maximum(.75 * largura / 4 - vao, 0).sum() + .5 * np.maximum(.75 * largura / 4 - np.diff(p[:4]), 0).sum() \
            + .004 * np.abs(p[4:8]).mean() + .004 * np.abs(p[12:16]).mean()
    sorte = np.random.default_rng(7); passo = np.array([.003] * 4 + [.06] * 4 + [.002] * 4 + [.05] * 4 + [.001])
    melhor = None
    for _ in range(6):
        p = np.concatenate([np.linspace(y.min(), y.max(), 9)[1::2] + sorte.normal(0, .001, 4), np.zeros(4), np.full(4, z.mean()), np.zeros(4), [largura / 9]])
        v = custo(p)
        for k in range(5000):
            q = p + passo * (1 - k / 5200) * sorte.normal(size=17) * (sorte.random(17) < .25)
            w = custo(q)
            if w < v: p, v = q, w
        if melhor is None or v < melhor[0]: melhor = (v, p)
    p = melhor[1]; retas = [(p[i], p[4 + i]) for i in range(4)]
    quem = np.stack([np.abs(y - a - b * dx) for a, b in retas]).argmin(0)
    juntas = {}
    for i, d in enumerate(LONGOS):
        x1 = no + RECUO[d]; x4 = x[sel[(quem == i) & (np.abs(y - p[i] - p[4 + i] * dx) < .6 * p[16])]].max() - .002
        for k, u in enumerate(NO_DEDO):
            px = x1 + u * (x4 - x1)
            juntas[d, k + 1] = np.array((px * s, p[i] + p[4 + i] * (px - no), p[8 + i] + p[12 + i] * (px - no)))
    criados[lado] = (retas, juntas, no)
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones; inv = arm.matrix_world.inverted(); pre = tem[f'{lado}Hand'][:-len(f'{lado}Hand')]
    for d in LONGOS:
        pai = eb[tem[f'{lado}Hand']]
        for k in (1, 2, 3, 4):
            n = f'{pre}{lado}Hand{d}{k}'; b = eb.get(n) or eb.new(n)
            b.use_connect = False; b.parent = pai
            b.head = inv @ Vector(juntas[d, k])
            b.tail = inv @ Vector(juntas[d, k + 1] if k < 4 else 2 * juntas[d, 4] - juntas[d, 3]); pai = b
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'PREPARAR dedos da mão {lado} refeitos pela malha (erro {melhor[0] * 1800:.1f} mm); pontas em', ' '.join(f'{d} {juntas[d, 4][1]:.3f}' for d in LONGOS))

# ---- Pesos em matriz (vértice x osso) ----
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


def filhos(n):
    r = [J[n]]
    def desce(b):
        for c in b.children: r.append(J[nome(c.name)]); desce(c)
    desce(arm.data.bones[ossos[J[n]]])
    return r


# 0) Dedos criados acima: mão -> falanges ao longo do dedo; de lado, cada ponto segue o dedo mais perto.
for lado, s in (('Left', 1), ('Right', -1)):
    if lado not in criados: continue
    retas, juntas, no = criados[lado]
    cadeia = [J[lado + 'Hand']] + [J[f'{lado}Hand{d}{i}'] for d in LONGOS for i in (1, 2, 3, 4)]
    tot = W[:, cadeia].sum(1); x = s * co[:, 0]; m = np.where((tot > 0) & (x > no - .03))[0]
    dist = np.stack([np.abs(co[m, 1] - a - b * (x[m] - no)) for a, b in retas], 1)
    largo = .006 - .0045 * suave(no, no + .02, x[m])               # na palma mistura os vizinhos; no dedo, quase não
    L = np.exp(-((dist - dist.min(1, keepdims=True)) / largo[:, None]) ** 2); L /= L.sum(1, keepdims=True)
    W[np.ix_(m, cadeia)] = 0
    for i, d in enumerate(LONGOS):
        x1, x4 = s * juntas[d, 1][0], s * juntas[d, 4][0]; u = (x[m] - x1) / (x4 - x1)
        f1 = suave(-.22, .14, u); f2 = suave(NO_DEDO[1] - .1, NO_DEDO[1] + .1, u); f3 = suave(NO_DEDO[2] - .1, NO_DEDO[2] + .1, u)
        p = L[:, i] * tot[m]
        W[m, J[lado + 'Hand']] += p * (1 - f1)
        for k, g in ((1, f1 - f2), (2, f2 - f3), (3, f3)): W[m, J[f'{lado}Hand{d}{k}']] += p * np.clip(g, 0, 1)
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

# ---- Malha original (--malha): da Mixamo ficam só os ossos e os pesos; pele, normais e textura são as do lutador ----
if len(resto) > 1:
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=resto[1])
    vindos = [x for x in bpy.data.objects if x not in antes]
    esq = next((x for x in vindos if x.type == 'ARMATURE'), None)
    if esq: esq.data.pose_position = 'REST'; bpy.context.view_layer.update()
    n = max((x for x in vindos if x.type == 'MESH'), key=lambda x: len(x.data.vertices))
    mundo = n.matrix_world.copy(); n.parent = None; n.modifiers.clear(); n.vertex_groups.clear()
    z = [(mundo @ v.co).z for v in n.data.vertices]; k = 1 / (max(z) - min(z))
    n.data.transform(Matrix.Translation((0, 0, -min(z) * k)) @ Matrix.Scale(k, 4) @ mundo); n.matrix_world = Matrix.Identity(4)
    perto = KDTree(nv)
    for i, c in enumerate(co): perto.insert(c, i)
    perto.balance()
    acha = [perto.find(v.co) for v in n.data.vertices]; longe = max(a[2] for a in acha)
    if longe > .004: sys.exit(f'ERRO: a malha original não é a mesma do FBX (diferença de {longe * 1800:.0f} mm)')
    W = W[[a[1] for a in acha]]
    for g in ossos: n.vertex_groups.new(name=g)
    for i in range(len(ossos)):
        for v in np.where(W[:, i] > 0)[0]: n.vertex_groups[i].add([int(v)], float(W[v, i]), 'REPLACE')
    n.parent = arm; n.matrix_parent_inverse = arm.matrix_world.inverted(); n.modifiers.new('Armature', 'ARMATURE').object = arm
    for x in vindos + [o]:
        if x != n: bpy.data.objects.remove(x)
    o = n; me = o.data
    print(f'PREPARAR malha original mantida ({len(me.vertices)} vértices, diferença máxima {longe * 1800:.2f} mm)')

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
if resto and resto[0] != '-': bpy.ops.wm.save_as_mainfile(filepath=resto[0])
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_animations=False, export_skins=True,
                          export_yup=True, export_apply=False, export_image_format='AUTO')
