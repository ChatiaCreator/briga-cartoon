// Run with node tools/liga.mjs 0.6 32. Mirror every matchup with the same seeds.
import { CHARACTERS } from '../src/sim/moves.js';
import { createGame, step } from '../src/sim/game.js';
import { Cpu } from '../src/cpu.js';

const level = Number(process.argv[2] || 0.6);
const repetitions = Number(process.argv[3] || 32);
const ids = Object.keys(CHARACTERS);
let seed = 77801;
const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 16) + 1;
const stats = Object.fromEntries(ids.map(id => [id, {
  wins: 0, played: 0, blocks: 0, bestCombo: 0, moves: {},
}]));
let games = 0, rounds = 0, frames = 0, draws = 0;
function play(chars, seeds) {
  const cpu = chars.map((_, i) => {
    const c = new Cpu(i, level);
    c.seed = seeds[i];
    return c;
  });
  const g = createGame(chars);
  while (g.phase !== 'matchEnd') {
    step(g, [cpu[0].input(g), cpu[1].input(g)]);
    if (g.frame > 60000) throw Error('Tempo excedido ' + chars);
    for (const e of g.events) {
      if (e.t === 'move') {
        const moves = stats[chars[e.f]].moves;
        moves[e.mv] = (moves[e.mv] || 0) + 1;
      }
      if (e.t === 'block') stats[chars[e.f]].blocks++;
      if (e.t === 'hit') {
        const s = stats[chars[e.by]];
        s.bestCombo = Math.max(s.bestCombo, e.combo);
      }
    }
  }
  games++;
  frames += g.frame;
  rounds += g.round;
  for (const id of chars) stats[id].played++;
  if (g.matchWinner === 2) draws++;
  else stats[chars[g.matchWinner]].wins++;
}
for (const [i, a] of ids.entries()) {
  for (const b of ids.slice(i + 1)) {
    for (let k = 0; k < repetitions; k++) {
      const s = random(), t = random();
      play([a,b], [s,t]);
      play([b,a], [t,s]);
    }
  }
}
console.log(JSON.stringify({level, games, rounds, frames, draws, stats}, null, 2));
