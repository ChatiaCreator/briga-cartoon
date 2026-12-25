// Toca golpes da biblioteca no boneco mestre, com o código de render do próprio jogo, e mede o que o corpo faz.
import path from 'node:path';
import { noNavegador, RAIZ } from './navegador.mjs';
import { GOLPES, GOLPES_DE, tocar } from '../../src/render/golpes.js';

const MESTRE = { arquivos: { '/mestre.glb': path.join(RAIZ, 'tools/models_src/boneco_mestre.glb') } };

// Todos os golpes como a biblioteca descreve, e cada ajuste que algum lutador faz neles.
export function usos() {
  const lista = new Map(Object.keys(GOLPES).map((id) => [id, { id, golpe: id, quem: [], toca: tocar(id) }]));
  for (const [lutador, golpes] of Object.entries(GOLPES_DE)) {
    for (const [botao, refs] of Object.entries(golpes)) {
      for (const ref of Array.isArray(refs) ? refs : [refs]) {
        const golpe = ref.golpe || ref;
        const toca = tocar(ref);
        const { hand, grip, ...corpo } = toca[7] || {};
        const igual = JSON.stringify([...toca.slice(0, 7), corpo]);
        const base = lista.get(golpe);
        const mesmo = JSON.stringify([...base.toca.slice(0, 7), base.toca[7] || {}]) === igual;
        const id = mesmo ? golpe : `${golpe} ${igual}`;
        if (!lista.has(id)) lista.set(id, { id: `${golpe} (${lutador}.${botao})`, golpe, quem: [], toca });
        lista.get(id).quem.push(`${lutador}.${botao}`);
      }
    }
  }
  return [...lista.values()];
}

// Prepara o boneco e a função que põe ele no instante t (segundos da animação) de um golpe.
const PREPARAR = `
const T = await import('three');
const { Character, loadGLTF } = await import('/src/render/character.js');
const { sharedClips } = await import('/src/render/view.js');
const { basePose } = await import('/src/render/poses.js');
const { shared } = await sharedClips();
const c = new Character(await loadGLTF('/mestre.glb'), { id: 'mestre', extraClips: shared, size: 1, mixamo: true });
const LIMPA = { ...basePose(), hip: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0] };
const suave = (k) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
function por([clip, t0, a0, a1, t3, giro, vira, opcoes], t) {
  // O mesmo vaivém de poses.js: de frente no começo, virado no acerto, de frente no fim.
  const k = !vira ? 1 : t < a0 ? suave((t - t0) / (a0 - t0)) : t > a1 ? 1 - suave((t - a1) / (t3 - a1)) : 1;
  const { hand, grip, crouchUpper, airUpper, crouchKick, ...o } = opcoes || {};
  let P = { ...LIMPA, clip, clipTime: t, clipYaw: giro * k, ...o };
  if (crouchUpper) P = { ...LIMPA, clip: 'Crouch_Idle', clipTime: 0.5, upper: [clip, t], balancePunch: clip === 'Punching', punchExtension: 1, spine: [0.16, 0, 0], head: [-0.25, 0, 0] };
  if (airUpper) P = { ...LIMPA, clip: 'Jumping', clipTime: 0.8, lockXZ: true, clampUp: true, upper: [clip, t], balancePunch: true, spine: [0.1, 0, 0] };
  if (crouchKick) P = { ...P, legsIK: true, lf: [0, 0.02, crouchKick.reach], rf: [0, 0, 0], toe: [0.5, 0], hip: [0, -0.01, crouchKick.lean], spine: [-0.02, 0.25, 0] };
  c.solvePose({ ...P, floor: P.floor || (crouchKick ? 'plant' : 'lift') });
  c.root.updateMatrixWorld(true);
}
`;

// Posição (metros; x para a esquerda do boneco, y para cima, z para a frente) de cada parte que pode acertar.
export function medir(lista = usos(), passo = 0.02) {
  return noNavegador(`${PREPARAR}
    const PARTES = { maoE: 'LeftHand', maoD: 'RightHand', cotoveloE: 'LeftForeArm', cotoveloD: 'RightForeArm', joelhoE: 'LeftLeg', joelhoD: 'RightLeg', peE: 'LeftFoot', peD: 'RightFoot', cabeca: 'Head' };
    const v = new T.Vector3(), n = c.mesh.geometry.attributes.position.count;
    const chao = () => { let y = 9; for (let i = 0; i < n; i += 3) { c.mesh.getVertexPosition(i, v); y = Math.min(y, v.applyMatrix4(c.mesh.matrixWorld).y); } return y; };
    return dados.lista.map(({ toca }) => {
      const [clip, t0, a0, a1, t3] = toca;
      const duracao = c.clips[clip]?.duration;
      if (!duracao) return { duracao: 0, quadros: [] };
      const tempos = new Set([a0, (a0 + a1) / 2, a1]);
      for (let t = t0; t <= t3 + 1e-6; t += dados.passo) tempos.add(t);
      const quadros = [...tempos].sort((a, b) => a - b).map((t) => {
        por(toca, t);
        const q = { t: +t.toFixed(3) };
        for (const [k, osso] of Object.entries(PARTES)) { c.b[osso].getWorldPosition(v); q[k] = [v.x, v.y, v.z].map((x) => +x.toFixed(3)); }
        return q;
      });
      const pisos = [t0, a0, (a0 + a1) / 2, a1, t3].map((t) => { por(toca, t); return +chao().toFixed(3); });
      return { duracao: +duracao.toFixed(3), quadros, pisos };
    });`, { lista, passo }, MESTRE);
}

// Folha de fotos (JPEG) com cada item no instante pedido: [{ toca, t, titulo, sub, cor }].
export async function fotografar(itens, { colunas = 8, lado = 230 } = {}) {
  const url = await noNavegador(`${PREPARAR}
    const { colunas, lado } = dados, linhas = Math.ceil(dados.itens.length / colunas);
    const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(lado, lado, false); r.setClearColor(0x2a2c44);
    const cena = new T.Scene(), luz = new T.DirectionalLight(0xfff2dc, 2.5); luz.position.set(-4, 9, 7);
    cena.add(luz, new T.HemisphereLight(0xfff0d8, 0x5a5a7a, 1.5), new T.GridHelper(10, 40, 0x888caf, 0x474965), c.root);
    c.root.rotation.y = 1.15; // o lado que a luta mostra
    const cam = new T.PerspectiveCamera(30, 1, 0.04, 50); cam.position.set(0.2, 1.15, 5); cam.lookAt(0.2, 1, 0);
    const tela = document.createElement('canvas'); tela.width = lado * colunas; tela.height = lado * linhas;
    const g = tela.getContext('2d');
    dados.itens.forEach((it, i) => {
      const x = (i % colunas) * lado, y = Math.floor(i / colunas) * lado;
      if (it.toca) { por(it.toca, it.t); r.render(cena, cam); g.drawImage(r.domElement, x, y); }
      g.fillStyle = it.cor || '#fff'; g.font = 'bold 14px sans-serif'; g.fillText(it.titulo || '', x + 6, y + 18, lado - 10);
      g.fillStyle = '#b9bbd6'; g.font = '12px sans-serif'; g.fillText(it.sub || '', x + 6, y + 34, lado - 10);
    });
    return tela.toDataURL('image/jpeg', 0.88);`, { itens, colunas, lado }, MESTRE);
  return Buffer.from(url.split(',')[1], 'base64');
}
