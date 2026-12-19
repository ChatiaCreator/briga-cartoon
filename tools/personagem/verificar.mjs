// Verifica se um modelo (.glb de tools/models_src) cumpre o padrão de personagens (ver README.md).
// Uso: node tools/personagem/verificar.mjs <modelo.glb ...> | --todos   [--json]
// Sai com 1 se algum modelo for reprovado. ERRO reprova; AVISO pede uma olhada.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as T from '../../vendor/three/build/three.module.min.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, '../..'), SRC = path.join(RAIZ, 'tools/models_src');
// As bibliotecas ficam em tools/optimize/node_modules (npm install lá).
const req = createRequire(path.join(RAIZ, 'tools/optimize/build.mjs'));
const pacote = (n) => import(pathToFileURL(req.resolve(n)).href);
const core = await pacote('@gltf-transform/core'), ext = await pacote('@gltf-transform/extensions');
const { NodeIO } = core.NodeIO ? core : core.default, { ALL_EXTENSIONS } = ext.ALL_EXTENSIONS ? ext : ext.default;
const mo = await pacote('meshoptimizer'), { MeshoptDecoder } = mo.MeshoptDecoder ? mo : mo.default;
await MeshoptDecoder.ready;
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const LADOS = ['Left', 'Right'], DEDOS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
export const OSSOS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End',
  ...LADOS.flatMap((l) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase', 'Toe_End',
    ...DEDOS.flatMap((d) => [1, 2, 3, 4].map((i) => `Hand${d}${i}`))].map((n) => l + n))];
const limpo = (n) => n.replace(/^mixamorig[:_]?/, '');
const graus = (r) => r * 180 / Math.PI, r1 = (x) => Math.round(x * 10) / 10, pct = (x) => `${r1(x * 100)}%`;

// arquivo: caminho de um .glb ou um Document já aberto (testes).
async function ler(arquivo) {
  const raiz = (typeof arquivo === 'string' ? await io.read(arquivo) : arquivo).getRoot(), mundo = new Map();
  const visita = (no, pai) => {
    const m = new T.Matrix4().compose(new T.Vector3(...no.getTranslation()), new T.Quaternion(...no.getRotation()), new T.Vector3(...no.getScale()));
    mundo.set(no, pai ? pai.clone().multiply(m) : m);
    for (const c of no.listChildren()) visita(c, mundo.get(no));
  };
  for (const n of raiz.listScenes()[0].listChildren()) visita(n, null);
  const osso = new Map([...mundo.keys()].map((n) => [limpo(n.getName()), n]));
  return { raiz, mundo, osso, pos: (n) => new T.Vector3().setFromMatrixPosition(mundo.get(osso.get(n))) };
}
const ref = await ler(path.join(SRC, 'hotmonster.glb'));

// Medidas do corpo, em frações da altura.
function medidas(pos) {
  const d = (a, b) => pos(a).distanceTo(pos(b)), m = (f) => (f('Left') + f('Right')) / 2;
  return {
    'altura do ombro': m((l) => pos(l + 'Arm').y), 'altura do quadril': m((l) => pos(l + 'UpLeg').y),
    'comprimento do braço': m((l) => d(l + 'Arm', l + 'ForeArm') + d(l + 'ForeArm', l + 'Hand')),
    'comprimento da perna': m((l) => d(l + 'UpLeg', l + 'Leg') + d(l + 'Leg', l + 'Foot')),
    'largura dos ombros': d('LeftArm', 'RightArm'),
  };
}

export async function verificar(arquivo, mestre) {
  const r = [], num = {};
  const erro = (ok, t) => r.push([ok ? 'OK' : 'ERRO', t]), aviso = (ok, t) => r.push([ok ? 'OK' : 'AVISO', t]);
  const M = await ler(arquivo), { raiz, mundo, osso, pos } = M;

  // ---- Arquivo ----
  const prims = raiz.listMeshes().flatMap((m) => m.listPrimitives()), pele = raiz.listSkins()[0];
  erro(raiz.listSkins().length === 1 && raiz.listMeshes().length === 1 && prims.length === 1, `1 malha, 1 material e 1 esqueleto (tem ${raiz.listMeshes().length} malha(s), ${prims.length} parte(s), ${raiz.listSkins().length} esqueleto(s))`);
  if (!pele || !prims.length) return { r, num };
  const tris = prims.reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  erro(tris <= 60000, `até 60.000 triângulos (tem ${Math.round(tris).toLocaleString('pt-BR')})`);
  aviso(tris >= 10000 && tris <= 40000, `ideal de 10.000 a 40.000 triângulos`);
  for (const m of raiz.listMaterials()) {
    const tex = m.getBaseColorTexture(), tam = tex?.getSize();
    erro(!!tex, 'textura de cor presente');
    if (tam) aviso(Math.min(...tam) >= 1024, `textura de 1024 ou mais (tem ${tam.join('x')})`);
    erro(m.getAlphaMode() === 'OPAQUE', `material opaco (está ${m.getAlphaMode()})`);
    // Sem mapa, o valor puro vale; com mapa, ele decide ponto a ponto.
    if (!m.getMetallicRoughnessTexture()) erro(m.getMetallicFactor() <= .1, `material sem metal (está ${r1(m.getMetallicFactor())})`);
  }

  // ---- Esqueleto ----
  const juntas = pele.listJoints(), nomes = juntas.map((j) => limpo(j.getName()));
  const faltam = OSSOS.filter((n) => !osso.has(n)), sobram = nomes.filter((n) => !OSSOS.includes(n));
  erro(!faltam.length, `esqueleto Mixamo de 65 ossos${faltam.length ? ` (faltam ${faltam.length}: ${faltam.slice(0, 4).join(', ')}…)` : ''}`);
  erro(!sobram.length, `nenhum osso estranho${sobram.length ? ` (${sobram.slice(0, 4).join(', ')})` : ''}`);
  const corpo = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...LADOS.flatMap((l) => ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => l + n))];
  if (corpo.some((n) => !osso.has(n))) return { r, num };
  let giroOsso = 0, pior = '';
  for (const n of nomes) {
    if (!ref.osso.has(n)) continue;
    const q = (x) => { const a = new T.Quaternion(); x.mundo.get(x.osso.get(n)).decompose(new T.Vector3(), a, new T.Vector3()); return a; };
    const g = graus(q(M).angleTo(q(ref))); if (g > giroOsso) { giroOsso = g; pior = n; }
  }
  erro(giroOsso <= 2, `ossos alinhados à referência do jogo (pior: ${pior || '-'} ${r1(giroOsso)}°; corrige com match_rig.mjs)`);

  // ---- Malha em repouso, já com a pele aplicada ----
  const P = prims[0], acc = (n) => P.getAttribute(n), nv = acc('POSITION').getCount();
  const ibm = juntas.map((j, i) => new T.Matrix4().fromArray(pele.getInverseBindMatrices().getElement(i, [])));
  const J = [], W = []; { const a = [], b = []; for (let v = 0; v < nv; v++) { J.push(...acc('JOINTS_0').getElement(v, a)); W.push(...acc('WEIGHTS_0').getElement(v, b)); } }
  const base = []; { const a = []; for (let v = 0; v < nv; v++) base.push(new T.Vector3(...acc('POSITION').getElement(v, a))); }
  const pelar = (mats) => { // mats: matriz de mundo por junta
    const S = mats.map((m, i) => m.clone().multiply(ibm[i])), out = new Float32Array(nv * 3), t = new T.Vector3();
    for (let v = 0; v < nv; v++) for (let k = 0; k < 4; k++) {
      const w = W[v * 4 + k]; if (!w) continue;
      t.copy(base[v]).applyMatrix4(S[J[v * 4 + k]]); out[v * 3] += t.x * w; out[v * 3 + 1] += t.y * w; out[v * 3 + 2] += t.z * w;
    }
    return out;
  };
  const rep = pelar(juntas.map((j) => mundo.get(j)));
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let i = 0; i < rep.length; i++) { lo[i % 3] = Math.min(lo[i % 3], rep[i]); hi[i % 3] = Math.max(hi[i % 3], rep[i]); }
  const H = hi[1] - lo[1]; num.altura = H;
  erro(Math.abs(H - 1) <= .03, `altura 1,0 (tem ${H.toFixed(3)})`);
  erro(Math.abs(lo[1]) <= .01, `pés no chão (diferença de ${pct(Math.abs(lo[1]))})`);
  erro(Math.abs(pos('Hips').x) <= .02 && Math.abs(pos('Hips').z) <= .06, 'corpo centralizado');
  erro(LADOS.every((l) => pos(l + 'ToeBase').z > pos(l + 'Foot').z) && pos('LeftArm').x > 0, 'de frente para +Z');

  // ---- Pose de repouso ----
  for (const l of LADOS) {
    const b = pos(l + 'Hand').sub(pos(l + 'Arm')), queda = graus(Math.atan2(Math.abs(b.y), Math.abs(b.x)));
    const [bom, max] = [8, 20], nl = l === 'Left' ? 'esquerdo' : 'direito';
    (queda > max ? erro : aviso)(queda <= bom, `T-pose: braço ${nl} na horizontal (inclinação ${r1(queda)}°)`);
    if (!osso.has(l + 'HandIndex1') || !osso.has(l + 'HandPinky1')) continue;
    const m = pos(l + 'HandIndex1').sub(pos(l + 'HandPinky1')), giro = graus(Math.atan2(Math.abs(m.y), Math.abs(m.z)));
    num['giro ' + l] = giro;
    (giro > 30 ? erro : aviso)(giro <= 10, `mão ${l === 'Left' ? 'esquerda' : 'direita'} com a palma para o chão (giro ${r1(giro)}°)`);
  }
  let assim = 0, qual = '';
  for (const n of ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']) { const a = pos('Left' + n), b = pos('Right' + n), d = Math.hypot(a.x + b.x, a.y - b.y, a.z - b.z); if (d > assim) { assim = d; qual = n; } }
  num.assimetria = assim; aviso(assim <= .03, `juntas simétricas (pior: ${qual} ${pct(assim)} da altura)`);
  const med = medidas(pos); num.medidas = med;
  if (mestre) for (const [k, v] of Object.entries(med)) aviso(Math.abs(v / mestre[k] - 1) <= .15, `${k} perto do boneco mestre (${r1((v / mestre[k] - 1) * 100)}%)`);

  // ---- Pesos ----
  const lado = nomes.map((n) => n.startsWith('Left') ? 1 : n.startsWith('Right') ? -1 : 0), dedo = nomes.map((n) => DEDOS.findIndex((d) => n.includes('Hand' + d)));
  let sem = 0, soma = 0, cruz = 0; const usados = new Set();
  for (let v = 0; v < nv; v++) {
    let s = 0, c = 0; const x = rep[v * 3];
    for (let k = 0; k < 4; k++) { const w = W[v * 4 + k], j = J[v * 4 + k]; s += w; if (w > .2) usados.add(j); if (lado[j] * x < -.03) c += w; }
    if (s < .01) sem++; else if (Math.abs(s - 1) > .02) soma++;
    if (c > .1) cruz++;
  }
  erro(!acc('JOINTS_1'), 'no máximo 4 ossos por vértice');
  erro(sem + soma === 0, `todo vértice com peso, somando 1 (${sem} sem peso, ${soma} com soma errada)`);
  num.cruzados = cruz / nv; (cruz / nv > .02 ? erro : aviso)(cruz / nv <= .002, `um lado não puxa o outro (${cruz} vértices, ${pct(cruz / nv)})`);
  // Costuras da textura: pontos repetidos no mesmo lugar precisam andar juntos.
  const lugar = new Map(); let abre = 0;
  const pesosDe = (v) => { const m = new Map(); for (let k = 0; k < 4; k++) m.set(J[v * 4 + k], (m.get(J[v * 4 + k]) || 0) + W[v * 4 + k]); return m; };
  for (let v = 0; v < nv; v++) {
    const c = [0, 1, 2].map((i) => Math.round(rep[v * 3 + i] * 1e5)).join(); const a = lugar.get(c);
    if (a === undefined) { lugar.set(c, v); continue; }
    const x = pesosDe(a), y = pesosDe(v); let d = 0; for (const j of new Set([...x.keys(), ...y.keys()])) d += Math.abs((x.get(j) || 0) - (y.get(j) || 0));
    if (d > .06) abre++;
  }
  num.costuras = abre / nv; (abre / nv > .01 ? erro : aviso)(abre / nv <= .001, `costuras fechadas (${abre} pontos se separam, ${pct(abre / nv)})`);
  const mortos = LADOS.flatMap((l) => DEDOS.filter((d) => !nomes.some((n, j) => n.startsWith(l + 'Hand' + d) && usados.has(j))).map((d) => l + d));
  aviso(!mortos.length, `os 10 dedos se mexem${mortos.length ? ` (parados: ${mortos.join(', ')})` : ''}`);

  // ---- Esforço: dobra as juntas e conta triângulos amassados e esticados ----
  const idx = P.getIndices()?.getArray() ?? Uint32Array.from({ length: nv }, (_, i) => i);
  const areas = (p) => { const a = new Float32Array(idx.length / 3), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(); for (let i = 0; i < a.length; i++) { A.fromArray(p, idx[i * 3] * 3); B.fromArray(p, idx[i * 3 + 1] * 3).sub(A); C.fromArray(p, idx[i * 3 + 2] * 3).sub(A); a[i] = B.cross(C).length(); } return a; };
  const A0 = areas(rep), total = A0.reduce((a, b) => a + b, 0);
  const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
  const esforco = (giros) => {
    const G = new Map(); // junta -> giro de mundo em torno dela
    for (const [n, e, g] of giros) G.set(osso.get(n), new T.Matrix4().makeRotationAxis(e, g * Math.PI / 180));
    const novo = new Map();
    const desce = (no, D) => {
      let d = D; const g = G.get(no);
      if (g) { const p = new T.Vector3().setFromMatrixPosition(mundo.get(no)); d = D.clone().multiply(new T.Matrix4().makeTranslation(p)).multiply(g).multiply(new T.Matrix4().makeTranslation(p.clone().negate())); }
      novo.set(no, d.clone().multiply(mundo.get(no))); for (const c of no.listChildren()) desce(c, d);
    };
    for (const n of raiz.listScenes()[0].listChildren()) desce(n, new T.Matrix4());
    const a = areas(pelar(juntas.map((j) => novo.get(j)))); let ruim = 0;
    for (let i = 0; i < a.length; i++) if (A0[i] > 0 && (a[i] < .3 * A0[i] || a[i] > 2.5 * A0[i])) ruim += A0[i];
    return ruim / total;
  };
  const dois = (f) => LADOS.flatMap((l) => f(l, l === 'Left' ? 1 : -1));
  // Limites: cerca de 1,5 vez o pior dos 16 lutadores de dezembro de 2026. Acima de 1,5 vez o limite, reprova.
  const poses = {
    'cotovelo a 120°': [dois((l, s) => [[l + 'ForeArm', Y, -120 * s]]), .005],
    'pulso dobrado a 60°': [dois((l, s) => [[l + 'Hand', Z, -60 * s]]), .002],
    'pulso girado a 80°': [dois((l, s) => [[l + 'Hand', X, 80 * s]]), .002],
    'braço abaixado': [dois((l, s) => [[l + 'Arm', Z, -75 * s]]), .005],
    'braço erguido': [dois((l, s) => [[l + 'Arm', Z, 70 * s]]), .006],
    'chute alto': [[['LeftUpLeg', X, -100]], .009],
    'joelhada': [[['LeftUpLeg', X, -110], ['LeftLeg', X, 120]], .012],
  };
  num.esforco = {};
  for (const [n, [g, max]] of Object.entries(poses)) { const f = esforco(g); num.esforco[n] = f; (f > max * 1.5 ? erro : aviso)(f <= max, `pele aguenta: ${n} (${pct(f)} deformada, ideal até ${pct(max)})`); }
  return { r, num };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), json = args.includes('--json');
  let lista = args.filter((a) => !a.startsWith('--'));
  if (args.includes('--todos')) {
    // Os mesmos arquivos que o build usa.
    const b = fs.readFileSync(path.join(RAIZ, 'tools/optimize/build.mjs'), 'utf8');
    const nomes = [...b.match(/const FIGHTERS = \[(.*?)\]/s)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    const troca = Object.fromEntries([...b.match(/const MODEL_FILE = \{(.*?)\}/s)[1].matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]));
    lista = nomes.map((n) => path.join(SRC, `${troca[n] || n}.glb`));
  }
  if (!lista.length) { console.error('Uso: node tools/personagem/verificar.mjs <modelo.glb ...> | --todos [--json]'); process.exit(2); }
  const fm = path.join(SRC, 'boneco_mestre.glb'), mestre = fs.existsSync(fm) ? medidas((await ler(fm)).pos) : null;
  const tudo = {}; let falhou = false;
  for (const f of lista) {
    const { r, num } = await verificar(f, mestre), e = r.filter((x) => x[0] === 'ERRO'), a = r.filter((x) => x[0] === 'AVISO');
    falhou ||= e.length > 0; tudo[path.basename(f, '.glb')] = { erros: e.map((x) => x[1]), avisos: a.map((x) => x[1]), num };
    if (json) continue;
    console.log(`\n${path.basename(f)}: ${e.length ? 'REPROVADO' : 'APROVADO'} (${r.length} itens, ${e.length} erro(s), ${a.length} aviso(s))`);
    for (const [k, t] of lista.length > 1 ? [...e, ...a] : r) console.log(`  ${k.padEnd(5)} ${t}`);
  }
  if (json) console.log(JSON.stringify(tudo, null, 1));
  process.exit(falhou ? 1 : 0);
}
