// Mede cada golpe de chão de cada lutador CONTRA um adversário, com o jogo inteiro (regra e desenho).
//   node tools/golpes/contato.mjs --gravar  mede onde o golpe encosta e grava src/sim/alcance.js
//   node tools/golpes/contato.mjs [lutador ...] [--json]   confere: todo acerto precisa encostar (código de saída 1 se não)
//   --skins: todas as roupas; --virado: atacante olhando para a esquerda
import fs from 'node:fs';
import path from 'node:path';
import { noNavegador, RAIZ } from './navegador.mjs';
import { CHARACTERS } from '../../src/sim/moves.js';
import { semContato } from '../../src/sim/contato.js';
import { TOQUE as ANTES } from '../../src/sim/alcance.js';

const RUIDO = 40; // mm: diferença menor que esta é da medição, e a tabela fica com o valor que tinha
const SOBRA = 0.12; // metros entre o golpe e o corpo que ainda parecem contato

const NA_PAGINA = `
const T = await import('three');
const { GameView } = await import('/src/render/view.js');
const { variantCount } = await import('/src/render/poses.js');
const { createGame, step } = await import('/src/sim/game.js');
const { CHARACTERS } = await import('/src/sim/moves.js');
const { semContato } = await import('/src/sim/contato.js');
const lado = dados.virado ? -1 : 1, id = dados.id, chars = [id, id === 'flash' ? 'hotmonster' : 'flash'];
const V = await GameView.create(chars, 'feira', [dados.skin]);
V.fx.hit = V.fx.block = () => {};
const desenho = { render() {} };
const GOLPE = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm', 'Head'];
const CORPO = [['Hips', 'Spine2', .17], ['Spine2', 'Head', .13], ['LeftUpLeg', 'LeftLeg', .1], ['LeftLeg', 'LeftFoot', .07], ['RightUpLeg', 'RightLeg', .1],
  ['RightLeg', 'RightFoot', .07], ['LeftArm', 'LeftForeArm', .07], ['LeftForeArm', 'LeftHand', .06], ['RightArm', 'RightForeArm', .07], ['RightForeArm', 'RightHand', .06]];
const em = (c, n) => c.b[n].getWorldPosition(new T.Vector3());
const [ca, cv] = V.chars;
// Folga (m) entre as partes que batem e o corpo do adversário, com ele puxado 'puxa' metros para perto.
// plano: ignora a profundidade, ou seja, a folga que se vê na tela (a câmera olha de lado).
function folga(p, puxa = 0, plano = false) {
  let melhor = 9, parte = '';
  for (const [n, q] of p.golpe) for (const [a, b, r] of p.corpo) {
    const ax = a.x - puxa, dx = b.x - a.x, dy = b.y - a.y, dz = plano ? 0 : b.z - a.z, qz = plano ? 0 : q.z - a.z;
    const t = Math.max(0, Math.min(1, ((q.x - ax) * dx + (q.y - a.y) * dy + qz * dz) / (dx * dx + dy * dy + dz * dz)));
    const d = Math.hypot(q.x - ax - dx * t, q.y - a.y - dy * t, qz - dz * t) - r - .06;
    if (d < melhor) { melhor = d; parte = n; }
  }
  return [melhor, parte];
}
const pontos = () => ({ golpe: GOLPE.map((n) => [n, em(ca, n)]), corpo: CORPO.map(([a, b, r]) => [em(cv, a), em(cv, b), r]) });
let g = createGame(chars);
while (g.phase !== 'fight') step(g, [0, 0]);
// Sem snapshot: a pose do quadro exato, a que fica parada na tela no acerto (view.js adianta o tempo entre dois quadros).
const quadro = () => { step(g, [0, 0]); V.handleEvents(g.events); V.render(desenho, g, 1 / 60, 1); };
function comeca(dist, mv, vez) {
  const [f, o] = g.f, zero = { y: 0, st: 'idle', mv: '', sf: 0, vx: 0, vy: 0, pv: 0, inv: 0, combo: 0, ko: false, jug: 0, bounce: 0, hit: false, step: 0, stepPer: 0, stun: 0, buff: 0 };
  Object.assign(f, zero, { x: lado * Math.trunc(-dist / 2), facing: lado, hp: f.maxHp });
  Object.assign(o, zero, { x: lado * (Math.trunc(-dist / 2) + dist), facing: -lado, hp: o.maxHp });
  V.yaw = [null, null];
  g.hitstop = 0; g.proj = []; g.phase = 'fight'; g.timer = 5000;
  for (let i = 0; i < 12; i++) quadro();
  if (dados.gravar) Object.assign(f, { st: 'attack', mv, sf: 0, hit: false, chain: vez, step: 0 });
  else { const { iniciar } = regra; iniciar(f, mv, g, o); f.chain = vez; }
  V.hpCount = [vez + 1, 0];
}
const regra = dados.gravar ? null : await import('/src/sim/fighter.js');
const saida = [];
for (const [mv, m] of Object.entries(CHARACTERS[id].moves)) {
  if (semContato(id, mv, m)) continue;
  const vezes = Math.min(4, variantCount(id, mv));
  if (dados.gravar) {
    // Longe demais para acertar: só a pose. Distância em que cada quadro ativo encosta (a menor das versões do golpe).
    const porVez = [];
    for (let vez = 0; vez < vezes; vez++) {
      comeca(4400, mv, vez);
      const perfil = [];
      const fim = m.startup + Math.min(m.active, m.hits ? m.win : 99);
      while (g.f[0].st === 'attack' && g.f[0].sf < fim) {
        quadro();
        if (g.f[0].st !== 'attack' || g.f[0].sf < m.startup || g.f[0].mv !== mv) continue;
        const p = pontos(), d = Math.abs(g.f[1].x - g.f[0].x) / 1000;
        let achou = null, menor = [9, 0];
        for (let k = d - 2.6; k < d - .3; k += .02) { const [x] = folga(p, lado * k, lado < 0); if (x <= .03) { achou = d - k; break; } if (x < menor[0]) menor = [x, d - k]; }
        perfil.push([achou ? Math.round(achou * 1000) : 0, Math.round(menor[0] * 100), Math.round(menor[1] * 1000)]);
      }
      porVez.push(perfil);
    }
    saida.push({ id, mv, porVez });
  } else {
    const testa = (dist, vez) => {
      comeca(dist, mv, vez);
      const x0 = g.f[0].x;
      let corpo = pontos().corpo; // do quadro anterior: no do acerto ele já está recuando
      for (let i = 0; i < 150; i++) { quadro(); const p = pontos(); if (g.events.some((e) => e.t === 'hit' && e.f === 1)) { const [x, parte] = folga({ golpe: p.golpe, corpo }); return { dist, folga: +x.toFixed(3), tela: +folga({ golpe: p.golpe, corpo }, 0, true)[0].toFixed(3), parte, sf: g.f[0].sf }; } corpo = p.corpo; if (g.f[0].st !== 'attack') return null; }
      return null;
    };
    for (let vez = 0; vez < vezes; vez++) {
      let longe = null;
      for (let d = 2400; d >= 560 && !longe; d -= 80) longe = testa(d, vez);
      const meio = longe && testa(Math.round((longe.dist + 560) / 2), vez), perto = testa(560, vez);
      const pior = [longe, meio, perto].filter(Boolean).sort((a, b) => b.tela - a.tela)[0];
      saida.push({ id: id + (dados.skin ? '/' + dados.skin : ''), mv, vez, nome: m.name || '', alcance: longe?.dist || 0, pior: pior || null });
    }
  }
}
return saida;
`;

const TABELA = path.join(RAIZ, 'src/sim/alcance.js');
const args = process.argv.slice(2), gravar = args.includes('--gravar');
const pedidos = gravar ? [] : args.filter((a) => !a.startsWith('--')); // a tabela é sempre gravada inteira
const ids = pedidos.length ? pedidos : Object.keys(CHARACTERS);
if (gravar) fs.writeFileSync(TABELA, 'export const TOQUE = {};\nexport const ADIANTA = {};\n'); // mede sem os ajustes anteriores
async function medir() {
  const r = [], roupas = ids.flatMap((id) => [{ id }, ...(gravar || args.includes('--skins') ? (CHARACTERS[id].skins || []).map((k) => ({ id, skin: k.id })) : [])]);
  // A tabela vale para os dois sentidos e todas as roupas: o golpe precisa encostar em qualquer caso.
  const fila = roupas.flatMap((x) => (gravar ? [false, true] : [args.includes('--virado')]).map((virado) => ({ ...x, virado })));
  await Promise.all(Array.from({ length: 4 }, async () => { while (fila.length) r.push(...await noNavegador(NA_PAGINA, { ...fila.shift(), gravar })); }));
  if (!gravar) return r;
  const junto = new Map();
  for (const x of r) { const k = x.id + '.' + x.mv, j = junto.get(k); if (j) j.porVez.push(...x.porVez); else junto.set(k, { ...x, porVez: [...x.porVez] }); }
  return ids.flatMap((id) => Object.keys(CHARACTERS[id].moves).map((mv) => junto.get(id + '.' + mv)).filter(Boolean));
}
let r = await medir();

if (gravar) {
  // Primeiro quanto adiantar o desenho; depois, já adiantado, onde cada golpe encosta.
  const adianta = adiantar(r);
  fs.writeFileSync(TABELA, arquivo({}, adianta));
  r = await medir();
  fs.writeFileSync(TABELA, arquivo(tocar(r), adianta));
}
else {
  const ruins = r.filter((x) => x.pior && x.pior.tela > SOBRA).sort((a, b) => b.pior.tela - a.pior.tela);
  const nunca = r.filter((x) => !x.pior);
  if (args.includes('--json')) console.log(JSON.stringify(r));
  else {
    for (const x of ruins) console.log(`ERRO  ${x.id}.${x.mv}#${x.vez} ${x.nome}: acerta a ${Math.round(x.pior.tela * 100)} cm do corpo (distância ${x.pior.dist} mm)`);
    for (const x of nunca) console.log(`ERRO  ${x.id}.${x.mv}#${x.vez} ${x.nome}: não acerta nem de perto`);
    console.log(`${r.length} golpes contra um adversário: ${ruins.length} acertam sem encostar, ${nunca.length} nunca acertam.`);
  }
  if (ruins.length || nunca.length) process.exitCode = 1;
}

// Quantos quadros adiantar o desenho (até 30% da preparação) para o membro estar esticado no acerto.
function adiantar(lista) {
  const t = {};
  for (const { id, mv, porVez } of lista) {
    const m = CHARACTERS[id].moves[mv];
    const max = m.hits ? 0 : Math.min(6, Math.floor(m.startup * 0.3), m.active - 1);
    const op = Array.from({ length: max + 1 }, (_, k) => menor(porVez, k)), melhor = Math.max(...op);
    const k = op[0] >= melhor - 60 ? 0 : op.findIndex((d) => d >= melhor - 40);
    if (k) (t[id] ??= {})[mv] = k;
  }
  return t;
}

// Distância em que o golpe encosta no quadro do acerto. Golpe que anda pode acertar em qualquer quadro ativo: vale a menor da
// primeira metade.
function tocar(lista) {
  const t = {};
  for (const { id, mv, porVez } of lista) {
    const m = CHARACTERS[id].moves[mv], n = m.travel || m.dash ? Math.ceil(Math.min(m.active, 10) / 2) : 1;
    const novo = Math.min(...Array.from({ length: n }, (_, k) => menor(porVez, k))), antes = ANTES[id]?.[mv];
    (t[id] ??= {})[mv] = Math.abs(novo - antes) <= RUIDO ? antes : novo;
  }
  return t;
}

// A menor distância entre as versões do golpe no k-ésimo quadro ativo.
function menor(porVez, k) {
  return Math.min(...porVez.map((p) => { const [a, , b] = p[Math.min(k, p.length - 1)] || [0, 0, 0]; return a || b; }));
}

function arquivo(toque, adianta) {
  const js = (t) => JSON.stringify(Object.fromEntries(Object.keys(CHARACTERS).filter((id) => t[id]).map((id) => [id, t[id]])), null, 1).replace(/\n {2,}/g, ' ').replace(/\n }/g, ' }');
  return `// GERADO por tools/golpes/contato.mjs --gravar. Não edite à mão: rode de novo se mudar uma animação ou um golpe.
// Distância (mm) entre os dois lutadores em que cada golpe encosta no adversário, no quadro do acerto.
export const TOQUE = ${js(toque)};

// Quadros que o desenho do golpe vai adiantado no acerto, para o braço ou a perna já estar esticado (só desenho).
export const ADIANTA = ${js(adianta)};
`;
}
