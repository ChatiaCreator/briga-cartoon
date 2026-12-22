// Local tournament. State changes only at the end of a match or on a menu action.
import { CHARACTERS } from './sim/moves.js';

export const LENGTH = 8;
export const CREDITS = 3;
export const SAVE_KEY = 'fightfriends-arcade-v1';
export const RECORD_KEY = 'fightfriends-record-v1';

function shuffle(list, random) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function tournament(player, skin, level, stages, random = Math.random) {
  const pool = shuffle(Object.keys(CHARACTERS).filter(id => id !== player), random);
  const bosses = pool.filter(id => CHARACTERS[id].boss);
  const regular = pool.filter(id => !CHARACTERS[id].boss);
  const roster = [...regular.slice(0, LENGTH - bosses.length), ...bosses];
  const arenas = shuffle(stages.filter(s => !bosses.some(id => CHARACTERS[id].stage === s) && s !== 'whitehouse'), random);
  const fights = roster.map((id, i) => ({
    id, stage: CHARACTERS[id].stage || arenas[i % arenas.length],
  }));
  return { player, skin, level, fights, index: 0, credits: CREDITS, score: 0, status: 'ready', bonus: 0 };
}

export function fightOptions(run) {
  const { id, stage } = run.fights[run.index];
  const finalBoss = run.index === LENGTH - 1;
  const cpuLevel = Math.min(1.1, run.level * (0.65 + run.index * 0.06) + (finalBoss ? 0.05 : 0));
  return { chars: [run.player, id], opts: { cpuLevel, finalBoss, stage, skins: [run.skin, null] } };
}

export function scoreRound(g, bestCombo) {
  if (g.roundWinner !== 0) return 0;
  const perfect = g.f[0].hp === g.f[0].maxHp;
  return g.timer * 20 + (perfect ? 3000 : 0) + (bestCombo >= 10 ? 1500 : bestCombo >= 5 ? 500 : 0);
}

export function finish(run, winner, points) {
  if (run.status !== 'ready') return;
  run.bonus = 0;
  if (winner === 2) run.status = 'draw';
  else if (winner === 1) run.status = run.credits > 0 ? 'lost' : 'over';
  else {
    run.index++;
    run.bonus = 1000 + points;
    if (run.index === LENGTH) {
      run.status = 'champion';
      run.bonus += 10000 + (run.credits === CREDITS ? 15000 : 0);
    } else run.status = 'won';
    run.score += run.bonus;
  }
}

export function retry(run) {
  if (run.status === 'lost') {
    if (!run.credits) return;
    run.credits--;
  } else if (!['won', 'draw'].includes(run.status)) return;
  run.status = 'ready';
  run.bonus = 0;
}

export function rank(score) {
  return ['D','C','B','A','S','S+'][[10000,20000,30000,45000,60000].filter(t => score >= t).length];
}

export function restore(data, stages) {
  try {
    const r = JSON.parse(data);
    // A stage taken out of the game: that fight goes to another one instead of losing the campaign.
    for (const f of r?.fights || []) if (f && !stages.includes(f.stage)) f.stage = stages.find((s) => s !== 'whitehouse');
    if (!r || !Object.hasOwn(CHARACTERS, r.player) || ![0.25,0.6,0.95,1.1].includes(r.level)
      || !Number.isInteger(r.index) || r.index < 0 || r.index >= LENGTH
      || !Number.isInteger(r.credits) || r.credits < 0 || r.credits > CREDITS
      || !Number.isSafeInteger(r.score) || r.score < 0
      || !['ready','won','draw','lost'].includes(r.status) || (r.status === 'lost' && !r.credits)
      || r.fights.length !== LENGTH || new Set(r.fights.map(f => f.id)).size !== LENGTH
      || r.fights.some(f => f.id === r.player || !Object.hasOwn(CHARACTERS, f.id) || !stages.includes(f.stage))
      || !CHARACTERS[r.fights.at(-1).id].boss) return null;
    return r;
  } catch { return null; }
}
