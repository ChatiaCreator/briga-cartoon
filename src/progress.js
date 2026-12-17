import { CHARACTERS } from './sim/moves.js';

export const ids = Object.keys(CHARACTERS);
export const key = 'fightfriends-profile-v1';
const ranks = [[5,'Novato'],[10,'Brigão'],[20,'Lutador'],[30,'Veterano'],[40,'Guerreiro'],
  [50,'Elite'],[60,'Mestre'],[70,'Grande Mestre'],[80,'Imortal'],[90,'Lenda'],[99,'Campeão Mundial'],[100,'Lenda do Fight Friends']];

export function level(xp) {
  let n = 1;
  while (n < 100 && xp >= 200 + 25 * (n-1)) {
    xp -= 200 + 25 * (n-1);
    n++;
  }
  return { n, rank: ranks.find(([end]) => n <= end)[1], current: n === 100 ? 1 : xp, need: n === 100 ? 1 : 200 + 25 * (n-1) };
}

function empty() {
  return { wins:0, losses:0, draws:0, frames:0, combo:0, specials:0, arcades:0, xp:0 };
}
export function newProfile() {
  return { version:1, name:'Jogador 1', avatar:'gustavo', fighters:Object.fromEntries(ids.map(id => [id,empty()])) };
}
export function decode(raw) {
  const v = JSON.parse(raw);
  if (v?.version !== 1 || !ids.includes(v.avatar) || typeof v.name !== 'string' ||
      !v.name.trim() || v.name.length > 20 || !v.fighters || Object.keys(v.fighters).length !== ids.length) throw Error('Perfil inválido');
  const p = newProfile();
  p.name = v.name.trim();
  p.avatar = v.avatar;
  for (const id of ids) for (const k of Object.keys(empty())) {
    const x = v.fighters[id]?.[k];
    if (!Number.isSafeInteger(x) || x < 0 || x > 1e12) throw Error('Dados inválidos');
    p.fighters[id][k] = x;
  }
  return p;
}
export const games = s => s.wins+s.losses+s.draws;
export function totals(p) {
  const all = empty();
  for (const s of Object.values(p.fighters)) for (const k of Object.keys(all)) {
    all[k] = k === 'combo' ? Math.max(all[k],s[k]) : all[k]+s[k];
  }
  return all;
}

// Only the local side earns rewards. Keep persistence outside the simulation.
export function settle(p,m) {
  const {game:g,mode,opts,me} = m;
  if (m.awarded || mode === 'train' || g.training || g.phase !== 'matchEnd' || g.matchWinner < 0) return;
  m.awarded = true;
  const id = g.f[me].char, s = p.fighters[id], t = g.records[me];
  const win = g.matchWinner === me, clear = win && opts.arcade && opts.finalBoss;
  const before = level(totals(p).xp);
  const lines = [['Partida',20]];
  if (win) lines.push(['Vitória',50]);
  if (t.perfect) lines.push(['Round perfeito',100]);
  if (win && t.finish && g.roundWinner === me) lines.push(['Final especial',30]);
  if (t.combo >= 10) lines.push(['Combo de 10+',25]);
  if (win && mode === 'cpu' && (opts.difficulty ?? opts.cpuLevel) >= .95) lines.push(['Dificuldade',50]);
  if (win && mode === 'online') lines.push(['Online',80]);
  if (clear) { lines.push(['Chefão',200],['Arcade',500]); s.arcades++; }
  const xp = lines.reduce((sum,[,value]) => sum+value,0);
  s[win ? 'wins' : g.matchWinner === 2 ? 'draws' : 'losses']++;
  s.xp += xp;
  s.frames += g.frame;
  s.specials += t.specials;
  s.combo = Math.max(s.combo,t.combo);
  const after = level(totals(p).xp);
  return { xp, lines, after, promoted:after.n > before.n, id };
}
