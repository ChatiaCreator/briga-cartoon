// Multipliers for choices, never damage or health.
export const profiles = {
  hotmonster:   { pressure: 1.09, jump: 0.7, shot: 1.1 },
  flash:        { run: 1.7, dodge: 1.5 },
  genildo:      { shot: 1.7, jump: 0.65 },
  anderon:      { special: 16, pressure: 1.16, antiAir: 1.25 },
  hgl:          { guard: 1.12, low: 1.3 },
  davidson:     { dodge: 0.85, pressure: 1.2, special: 20, low: 1.5 },
  hallsmonster: { shot: 1.25, fourth: 1.15 },
  gustavo:      { low: 1.65, antiAir: 1.5, preferCombo: true },
  arthur:       { jump: 1.6, preferCombo: true },
  kazaa:        { low: 1.2, fourth: 1.3, pressure: 0.95 },
  jorge:        { pressure: 1.1, preferCombo: true },
  trump:        { fourth: 1.4, jump: 0.6 },
  lula:         { guard: 1.1, fourth: 1.4 },
};

// Only observed actions. Forget old patterns and never inspect the opponent's inputs.
export class Habits {
  constructor() {
    this.moves = [];
    this.jumps = [];
    this.air = false;
  }

  observe(g, opponent) {
    const air = opponent.st === 'jumpsquat' || opponent.st === 'air';
    if (air && !this.air) {
      this.jumps.push(g.frame);
      if (this.jumps.length > 3) this.jumps.shift();
    }
    this.air = air;
    for (const e of g.events) {
      if (e.t !== 'move' || e.f !== opponent.id) continue;
      this.moves.push({ mv: e.mv, frame: g.frame });
      if (this.moves.length > 5) this.moves.shift();
    }
  }

  repeats(move, frame) {
    return !!move && this.moves.filter(e => e.mv === move && frame - e.frame < 360).length >= 3;
  }

  jumpsOften(frame) {
    return this.jumps.length === 3 && frame - this.jumps[0] < 360;
  }
}

// [action, weight] entries are filtered before the draw. No overlapping thresholds.
export function choose(actions, random, last) {
  const weight = ([name, w]) => name === last && name !== 'walk' ? w * 0.35 : w;
  let point = random * actions.reduce((sum, a) => sum + weight(a), 0);
  for (const action of actions) {
    point -= weight(action);
    if (point < 0) return action[0];
  }
  return 'walk';
}
