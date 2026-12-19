// Confere a biblioteca de golpes (src/render/golpes.js) e mede cada golpe no boneco mestre.
// Uso: node tools/golpes/verificar.mjs [golpe ...] [--json]
// ERRO reprova (código de saída 1). AVISO pede uma olhada. O que cada item exige está em tools/golpes/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RAIZ } from './navegador.mjs';
import { medir, usos } from './medir.mjs';
import { GOLPES, GOLPES_DE } from '../../src/render/golpes.js';
import { CHARACTERS } from '../../src/sim/moves.js';

const ARTES = ['boxe', 'muaythai', 'taekwondo', 'capoeira', 'mma', 'futebol', 'rua', 'arma', 'poder', 'movimento'];
const PARTES = ['maoE', 'maoD', 'cotoveloE', 'cotoveloD', 'joelhoE', 'joelhoD', 'peE', 'peD', 'cabeca', 'maos'];
const OUTRO_LADO = { maoE: 'maoD', maoD: 'maoE', cotoveloE: 'cotoveloD', cotoveloD: 'cotoveloE', joelhoE: 'joelhoD', joelhoD: 'joelhoE', peE: 'peD', peD: 'peE' };
const ALCANCE = { mao: 0.45, cot: 0.3, joe: 0.35, pe: 0.6, cab: 0.15 }; // metros à frente do centro do corpo
const NO_AR = new Set(['aereo', 'socoAereo']);

// Botões que não passam pela biblioteca: agarrões, corrida, provocação e golpes com roteiro próprio em poses.js.
const COM_ROTEIRO = new Set(['nhp', 'throw', 'run', 'taunt', 'special', 'super', 'max', 'sp3', 'sp4', 'sp2']);

// Nomes das animações do jogo, lidos do cabeçalho do .glb.
export function clipesDoJogo(arquivo = path.join(RAIZ, 'assets/models/anims.glb')) {
  const b = fs.readFileSync(arquivo);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  return new Set(json.animations.map((a) => a.name.replace(/^[a-z_0-9]+:/, '')));
}

// Regras que não precisam do boneco.
export function conferirFicha(golpes = GOLPES, deQuem = GOLPES_DE, clipes = clipesDoJogo()) {
  const r = [];
  const erro = (golpe, texto) => r.push({ golpe, nivel: 'ERRO', texto });
  const nomes = new Map(), usados = new Set();
  for (const [id, g] of Object.entries(golpes)) {
    if (!/^[a-z0-9_]+$/.test(id)) erro(id, 'o código só pode ter letras minúsculas sem acento, números e _');
    if (!g.nome) erro(id, 'sem nome');
    else if (nomes.has(g.nome)) erro(id, `mesmo nome de ${nomes.get(g.nome)}`);
    nomes.set(g.nome, id);
    if (!ARTES.includes(g.arte)) erro(id, `arte desconhecida: ${g.arte}`);
    if (g.parte !== null && !PARTES.includes(g.parte)) erro(id, `parte desconhecida: ${g.parte}`);
    if (g.sentido && !['frente', 'cima', 'baixo'].includes(g.sentido)) erro(id, `sentido desconhecido: ${g.sentido}`);
    if (!clipes.has(g.clip)) erro(id, `a animação ${g.clip} não está em assets/models/anims.glb`);
    const t = g.tempos;
    if (!Array.isArray(t) || t.length !== 4 || t.some((x) => !Number.isFinite(x) || x < 0)) erro(id, 'tempos precisa de 4 números');
    else if (t.some((x, i) => i && x < t[i - 1])) erro(id, `tempos fora de ordem: ${t.join(', ')}`);
  }
  for (const [lutador, lista] of Object.entries(deQuem)) {
    const botoes = CHARACTERS[lutador]?.moves;
    if (!botoes) { erro(lutador, 'lutador não existe em src/sim/moves.js'); continue; }
    for (const [botao, refs] of Object.entries(lista)) {
      if (!botoes[botao]) erro(`${lutador}.${botao}`, 'botão não existe em src/sim/moves.js');
      for (const ref of Array.isArray(refs) ? refs : [refs]) {
        const golpe = ref.golpe || ref;
        usados.add(golpe);
        if (!golpes[golpe]) erro(`${lutador}.${botao}`, `golpe fora da biblioteca: ${golpe}`);
      }
    }
    for (const b of Object.keys(botoes)) if (!lista[b] && !COM_ROTEIRO.has(b)) erro(`${lutador}.${b}`, 'botão sem golpe');
  }
  for (const id of Object.keys(CHARACTERS)) if (!deQuem[id]) erro(id, 'lutador sem golpes na biblioteca');
  for (const id of Object.keys(golpes)) if (!usados.has(id)) r.push({ golpe: id, nivel: 'AVISO', texto: 'nenhum lutador usa' });
  return r;
}

// Regras medidas no boneco mestre. `uso` vem de usos(), `m` de medir().
export function conferirMedida(uso, m, g = GOLPES[uso.golpe]) {
  const r = [];
  const nota = (nivel, texto) => r.push({ golpe: uso.id, nivel, texto });
  const [, t0, a0, a1, t3, , , opcoes] = uso.toca;
  if (!m.duracao) { nota('ERRO', 'animação não encontrada'); return { notas: r }; }
  if (t3 > m.duracao + 0.02) nota('ERRO', `o fim (${t3} s) passa da animação (${m.duracao} s)`);
  const noAr = NO_AR.has(g.base) || !!(opcoes?.airUpper || opcoes?.clampUp);
  if (!noAr && Math.min(...m.pisos) < -0.08) nota('AVISO', `o corpo entra ${Math.round(-100 * Math.min(...m.pisos))} cm no chão`);
  if (g.parte === null) return { notas: r };

  const pos = (q) => (g.parte === 'maos' ? (q.maoE[2] > q.maoD[2] ? q.maoE : q.maoD) : q[g.parte]);
  const janela = m.quadros.filter((q) => q.t >= a0 - 1e-3 && q.t <= a1 + 1e-3);
  const maior = (lista, f) => lista.reduce((a, q) => (f(q) > f(a) ? q : a));
  const frente = (q) => pos(q)[2], altura = (q) => pos(q)[1];
  const melhor = maior(janela, frente);
  const medida = { alcance: frente(melhor), altura: altura(melhor), quando: melhor.t };
  const sentido = g.sentido || 'frente';

  if (g.arte !== 'poder' && frente(melhor) < 0.1) nota('ERRO', `na hora do acerto, o golpe aponta para trás ou para o lado (${frente(melhor).toFixed(2)} m à frente)`);
  else if (sentido === 'frente') {
    const pico = maior(m.quadros, frente);
    const perda = frente(pico) - frente(melhor);
    medida.pico = pico.t;
    // Um giro passa pela frente mais de uma vez: só conta o pico vizinho do acerto.
    if (perda > 0.12 && Math.abs(pico.t - melhor.t) < 0.3) nota(perda > 0.25 ? 'ERRO' : 'AVISO', `acerta fora do ponto de maior alcance: perde ${Math.round(perda * 100)} cm (o melhor instante é ${pico.t.toFixed(2)} s)`);
    const minimo = ALCANCE[Object.keys(ALCANCE).find((k) => (g.parte).startsWith(k))];
    if (g.arte !== 'arma' && g.arte !== 'poder' && frente(melhor) < minimo) nota('AVISO', `alcance curto: ${frente(melhor).toFixed(2)} m (o esperado é ${minimo} m)`);
    const outro = OUTRO_LADO[g.parte];
    if (outro && /^(mao|pe)/.test(g.parte) && Math.max(...janela.map((q) => q[outro][2])) > frente(melhor) + 0.12) nota('ERRO', `quem está na frente é ${outro}, não ${g.parte}`);
  } else {
    // Subindo, a parte precisa ter subido até o acerto; descendo, precisa ter descido.
    const antes = m.quadros.filter((q) => q.t <= a1 + 1e-3);
    const y1 = altura(janela[janela.length - 1]);
    const curso = sentido === 'cima' ? Math.max(...janela.map(altura)) - Math.min(...antes.map(altura)) : Math.max(...antes.map(altura)) - y1;
    medida.curso = +curso.toFixed(2);
    if (curso < 0.12) nota('ERRO', `devia ir para ${sentido}, mas quase não anda (${Math.round(curso * 100)} cm)`);
    const outro = OUTRO_LADO[g.parte];
    const ponta = (parte) => (sentido === 'cima' ? Math.max(...janela.map((q) => q[parte][1])) : -Math.min(...janela.map((q) => q[parte][1])));
    if (outro && /^(mao|joelho)/.test(g.parte) && ponta(outro) > ponta(g.parte) + 0.12) nota('ERRO', `quem vai para ${sentido} é ${outro}, não ${g.parte}`);
    if (g.arte !== 'arma' && g.arte !== 'poder' && frente(melhor) < 0.25) nota('AVISO', `na hora do acerto já passou do adversário: só ${frente(melhor).toFixed(2)} m à frente`);
    if (sentido === 'cima') {
      const falta = Math.max(...m.quadros.filter((q) => q.t <= a1 + 0.3).map(altura)) - Math.max(...janela.map(altura));
      if (falta > 0.25) nota('AVISO', `acerta antes do alto: ainda sobe ${Math.round(falta * 100)} cm depois`);
    }
  }
  return { notas: r, medida };
}

export async function verificar(so = []) {
  const ficha = conferirFicha();
  const lista = usos().filter((u) => !so.length || so.includes(u.golpe));
  // Uma ficha com animação que falta não dá para tocar, mas o resto ainda é medido.
  const medidas = await medir(lista);
  const golpes = lista.map((u, i) => ({ id: u.id, golpe: u.golpe, quem: u.quem, ...conferirMedida(u, medidas[i]) }));
  return { ficha, golpes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const so = args.filter((a) => !a.startsWith('--'));
  for (const id of so) if (!GOLPES[id]) { console.error(`Golpe fora da biblioteca: ${id}`); process.exit(2); }
  const { ficha, golpes } = await verificar(so);
  if (args.includes('--json')) console.log(JSON.stringify({ ficha, golpes }, null, 1));
  else {
    const notas = [...ficha, ...golpes.flatMap((g) => g.notas.map((n) => ({ ...n, quem: g.quem })))].sort((a, b) => (a.nivel < b.nivel ? 1 : a.nivel > b.nivel ? -1 : 0));
    for (const n of notas) console.log(`${n.nivel.padEnd(5)} ${n.golpe}: ${n.texto}${n.quem?.length ? ` [${n.quem.length > 4 ? `${n.quem.length} lutadores` : n.quem.join(', ')}]` : ''}`);
    const ruins = new Set(notas.filter((n) => n.nivel === 'ERRO').map((n) => n.golpe));
    console.log(`\n${Object.keys(GOLPES).length} golpes na biblioteca, ${golpes.length} conferidos contando os ajustes: ${ruins.size} com erro, ${notas.filter((n) => n.nivel === 'AVISO').length} avisos.`);
  }
  process.exit([...ficha, ...golpes.flatMap((g) => g.notas)].some((n) => n.nivel === 'ERRO') ? 1 : 0);
}
