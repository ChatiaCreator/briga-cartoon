// Tabela de golpes (tabela.html): cada golpe de um lutador, como sai, o que faz e a vantagem de quadros
// medida na própria simulação do jogo. Não depende da tela, então também roda nos testes.
import { CHARACTERS } from './sim/moves.js';
import { createGame, step } from './sim/game.js';
import { METER_CAP } from './sim/fighter.js';
import { DOWN, RIGHT } from './sim/bits.js';
import { GOLPES, GOLPES_DE, fonteDe } from './render/golpes.js';
import { names } from './pose-audit.js';
import { ESPECIAIS, SUPER_NAMES, MAX_NAMES } from './nomes.js';

// Grupos, na ordem em que aparecem.
export const GRUPOS = [
  ['Básicos', ['lp', 'hp', 'nhp', 'lk', 'hk']],
  ['Agachado', ['clp', 'chp', 'clk', 'chk']],
  ['No ar', ['jlp', 'jhp', 'jlk', 'jhk']],
  ['Com direção', ['cross', 'upper', 'over', 'low', 'throw']],
  ['Movimentos', ['fk', 'cw', 'dodge', 'run', 'slide', 'taunt']],
  ['Sequências', []], // os golpes que saem das sequências de cada lutador (targets em moves.js)
  ['Especiais', ['special', 'sp2', 'sp3', 'sp4', 'sp4c']],
  ['Super', ['super', 'max']],
];

const COMANDOS = {
  lp: 'SOCO', hp: 'SOCO+', nhp: 'SOCO+ colado', lk: 'CHUTE', hk: 'CHUTE+',
  clp: '↓ + SOCO', chp: '↓ + SOCO+', clk: '↓ + CHUTE', chk: '↓ + CHUTE+',
  jlp: 'no ar: SOCO', jhp: 'no ar: SOCO+', jlk: 'no ar: CHUTE', jhk: 'no ar: CHUTE+',
  cross: '→ + SOCO+', upper: '← + SOCO+', over: '→ + CHUTE', low: '← + CHUTE', throw: '→ ou ← + SOCO+ colado',
  fk: 'VOADORA', cw: 'ESTRELA', dodge: '← ←', run: '→ →', slide: '→ → + CHUTE', taunt: 'PROVOCAR',
  special: '↓ ↘ → + soco (ou SOCO + SOCO+)', sp2: '→ ↓ ↘ + soco (ou → + atalho)', sp3: '↓ ↙ ← + chute (ou ← + atalho)', sp4: '↓ ↙ ← + soco',
  super: 'SUPER (1 nível)', max: 'SUPER + SOCO+ (3 níveis)',
};
const BOTAO = { LP: 'SOCO', HP: 'SOCO+', LK: 'CHUTE', HK: 'CHUTE+' };
const ALTURA = { mid: 'meio', low: 'baixo', high: 'alto' };
// Estados em que o lutador já pode agir de novo (os mesmos do treino).
const LIVRE = new Set(['idle', 'walk', 'crouch', 'air', 'jumpsquat', 'land']);

// Como sai um golpe que vem de uma sequência: "SOCO, SOCO, SOCO+".
function comando(id, key, fundo = 0) {
  const c = CHARACTERS[id];
  const alvo = c.targets?.find((t) => t.to === key);
  if (alvo && fundo < 4) {
    const antes = comando(id, alvo.from, fundo + 1);
    return [...Array(alvo.minChain + 1).fill(antes), BOTAO[alvo.btn]].join(', ');
  }
  const pai = Object.entries(c.moves).find(([, m]) => m.into === key);
  if (pai) return `sai do ${nome(id, pai[0])} quando ele pega um golpe`;
  return COMANDOS[key] || key;
}

export function nome(id, key) {
  const m = CHARACTERS[id].moves[key];
  if (key === 'special') return ESPECIAIS[id] || 'Especial';
  if (key === 'super') return (SUPER_NAMES[id] || 'SUPER').replace(/!$/, '');
  if (key === 'max') return (MAX_NAMES[id] || 'SUPER MÁXIMO').replace(/!$/, '');
  if (key === 'tc') return m.name || CHARACTERS[id].combo || 'Sequência';
  if (key === 'tc2') return m.name || 'CHUTE QUE DERRUBA';
  return m.name || m.throw?.name || names[key] || key;
}

function grupoDe(id, key) {
  const g = GRUPOS.find(([, keys]) => keys.includes(key));
  if (g) return g[0];
  return CHARACTERS[id].targets?.some((t) => t.to === key) ? 'Sequências' : 'Outros';
}

// O que o golpe tem de especial, em palavras curtas.
function efeitos(m) {
  const e = [];
  if (m.throw) e.push('agarrão: não se defende');
  if (m.kd || m.finish?.kd) e.push('derruba');
  if (m.launch) e.push('lança para cima');
  if (m.bounce) e.push('quica no chão');
  if (m.fly) e.push('arremessa longe');
  if (m.invuln) e.push(`invencível ${m.invuln} quadros`);
  if (m.armor) e.push('aguenta um golpe');
  if (m.counter) e.push('contragolpe');
  if (m.projectile || m.burst || m.rain || m.wave) e.push('à distância');
  if (m.hits) e.push(`${m.hits.length} golpes`);
  if (m.chip) e.push('tira vida na defesa');
  if (m.guardBreak) e.push('quebra a guarda');
  if (m.heal || m.drain || m.steal) e.push('recupera vida');
  if (m.buff) e.push('fortalece');
  if (m.taunt) e.push('ganha barra de super');
  if (m.teleport || m.vanish || m.behind) e.push('aparece atrás');
  if (m.dash || m.travel) e.push('avança');
  if (m.jc) e.push('dá para pular atrás');
  return e;
}

// Põe o lutador 0 no golpe e roda a luta até os dois poderem agir. Devolve o que aconteceu.
function rodar(id, key, distancia, defende) {
  const m = CHARACTERS[id].moves[key];
  const g = createGame([id, id]);
  g.phase = 'fight';
  g.training = true;
  const [a, b] = g.f;
  a.x = -Math.round(distancia / 2);
  b.x = a.x + distancia;
  a.meter = METER_CAP;
  if (m.air) Object.assign(a, { y: 700, vy: 0, airAtk: true });
  Object.assign(a, { st: 'attack', mv: key, sf: 0, hit: false, guard: false, armor: 0, chain: 0, inv: m.invuln || 0, vx: 0 });
  // Defender é segurar para trás (o lutador 1 olha para a esquerda); golpe baixo, agachado.
  const guarda = !defende ? 0 : m.height === 'low' ? RIGHT | DOWN : RIGHT;
  let contato = null, n = 0, eu = null, ele = null, caiu = false;
  for (let i = 0; i < 600; i++) {
    step(g, [0, guarda]);
    for (const ev of g.events) {
      if (contato) break;
      if (ev.t === 'hit' && ev.by === 0) contato = 'acerto';
      else if (ev.t === 'block' && ev.f === 1) contato = 'defesa';
    }
    if (!contato) { if (i > 300 && a.st !== 'attack') return null; continue; }
    n++;
    if (b.st === 'fall' || b.st === 'down' || b.grab) caiu = true;
    if (eu === null && LIVRE.has(a.st)) eu = n;
    if (ele === null && LIVRE.has(b.st)) ele = n;
    if (eu !== null && ele !== null) break;
  }
  if (!contato) return null;
  return { contato, caiu, vantagem: eu !== null && ele !== null ? ele - eu : null };
}

// Vantagem no acerto ou na defesa: o primeiro ponto em que o golpe encosta, de perto para longe.
function medir(id, key, defende) {
  for (let d = 500; d <= 3000; d += 100) {
    const r = rodar(id, key, d, defende);
    if (r) return r;
  }
  return null;
}

function texto(r, esperado) {
  if (!r) return '—';
  if (r.contato !== esperado) return r.contato === 'acerto' ? 'não se defende' : '—';
  if (r.caiu && esperado === 'acerto') return 'derruba';
  if (r.vantagem === null) return '—';
  return (r.vantagem > 0 ? '+' : '') + r.vantagem;
}

// Uma linha por golpe do lutador.
export function tabelaDe(id) {
  const c = CHARACTERS[id];
  // Pelo grupo e, dentro dele, na ordem da lista (as sequências na ordem dos targets).
  const lugar = (key) => {
    const g = GRUPOS.findIndex(([nome]) => nome === grupoDe(id, key));
    const i = g < 0 ? 0 : GRUPOS[g][1].indexOf(key);
    return (g < 0 ? GRUPOS.length : g) * 100 + (i < 0 ? 50 + (c.targets || []).findIndex((t) => t.to === key) : i);
  };
  const keys = Object.keys(c.moves).sort((x, y) => lugar(x) - lugar(y));
  return keys.map((key) => {
    const m = c.moves[key];
    const ref = GOLPES_DE[id]?.[key];
    const golpes = ref === undefined ? null : (Array.isArray(ref) ? ref : [ref]).map((r) => {
      const g = GOLPES[typeof r === 'string' ? r : r.golpe];
      return { nome: g.nome, arte: g.arte, fonte: fonteDe(g.clip) };
    });
    const ataca = m.dmg > 0 && !m.throw;
    const acerto = ataca ? medir(id, key, false) : null;
    const defesa = ataca ? medir(id, key, true) : null;
    return {
      key, grupo: grupoDe(id, key), nome: nome(id, key), comando: comando(id, key),
      golpes, dano: m.throw ? m.dmg : m.dmg || 0,
      inicio: m.startup, ativo: m.active, recuperacao: m.recovery, total: m.startup + (m.active || 0) + (m.recovery || 0),
      altura: m.throw ? 'agarrão' : ataca ? ALTURA[m.height] || m.height : '—',
      efeitos: efeitos(m),
      acerto: m.throw ? 'agarra' : ataca ? texto(acerto, 'acerto') : '—',
      defesa: m.throw ? 'não se defende' : ataca ? texto(defesa, 'defesa') : '—',
    };
  });
}
