// Simple computer opponent. Produces an input bitmask from the game state, like a player.
// Runs only on the local machine (never online), so it may use its own random numbers.
import { UP, DOWN, LEFT, RIGHT, LP, HP, LK, HK, SUP, EX1, EX2, TAUNT } from './sim/bits.js';
import { CHARACTERS } from './sim/moves.js';
import { RULES } from './sim/fighter.js';
import { profiles, Habits, choose } from './strategy.js';

const SHOT_GAP = 150; // 2.5 s

export class Cpu {
  constructor(index, level = 0.6, finalBoss = false) {
    this.i = index;
    this.level = level;
    this.finalBoss = finalBoss;
    this.habits = new Habits();
    this.lastAction = '';
    this.hold = 0;
    this.queue = [];
    this.wait = 0;
    this.seed = (Date.now() & 0xffff) + 1;
    // Frame of the last projectile special (dog food, shot): at least SHOT_GAP frames between
    // two, or a far-away Hotmonster kept throwing dog food non-stop.
    this.lastShot = -1e9;
    this.lastTaunt = -1e9;
  }

  canShoot(char, g) {
    return !!char.moves.special.projectile && g.frame - this.lastShot >= SHOT_GAP;
  }

  rnd() {
    this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0;
    return (this.seed >>> 8) / 16777216;
  }

  input(g) {
    if (g.phase !== 'fight') { this.queue.length = 0; this.wait = this.hold = 0; return 0; }
    // Grabbed: sometimes escapes (more often on harder levels).
    const me = g.f[this.i];
    if (this.saveForMax == null) this.saveForMax = this.rnd() < 0.27;
    this.habits.observe(g, g.f[1 - this.i]);
    if (me.st === 'thrown') {
      if (me.sf === 2) this.techTry = this.rnd() < 0.15 + this.level * 0.45;
      this.queue = [];
      return this.techTry && me.sf === 3 ? HP : 0;
    }
    if (this.queue.length) return this.queue.shift();
    if (this.wait > 0) { this.wait--; return this.hold; }
    this.decide(g);
    return this.queue.length ? this.queue.shift() : this.hold;
  }

  plan(seq, holdAfter = 0, wait = 0) {
    this.queue = seq.slice();
    this.hold = holdAfter;
    this.wait = wait;
  }

  decide(g) {
    const me = g.f[this.i], o = g.f[1 - this.i];
    const fwd = me.facing > 0 ? RIGHT : LEFT, back = me.facing > 0 ? LEFT : RIGHT;
    const dist = Math.abs(o.x - me.x);
    let r = this.rnd();
    const rage = this.finalBoss && me.hp <= me.maxHp / 2;
    const lv = Math.min(1.1, this.level + (rage ? 0.12 : 0));
    const profile = profiles[me.char] || {};
    const pressure = (profile.pressure || 1) * (rage ? 1.2 : 1);
    const react = Math.round(14 - lv * 10); // frames of "thinking"
    const char = CHARACTERS[me.char];
    // Air combo (after a launcher or jumping in): CHUTE, then CHUTE+ while the first one connects.
    const AIR = [LK, 0, 0, 0, 0, 0, 0, 0, 0, 0, HK];

    // Anti-air: an opponent jumping in close gets the UPPER (back + SOCO+).
    if (o.y > 250 && (o.st === 'air' || o.st === 'attack')) {
      const anti = r / ((profile.antiAir || 1) + (this.habits.jumpsOften(g.frame) ? lv * 0.65 : 0));
      // VOLEIO (Gustavo): the jumping kick hurts more on someone in the air.
      if (char.moves.sp4?.airBonus && dist < 1600 && anti < 0.05 + lv * 0.25) { this.plan([DOWN, DOWN | back, back | LP, 0], 0, 30); return; }
      // Second special (→↓↘ + soco, the rising blow) when it has one, else the UPPER.
      if (CHARACTERS[me.char].moves.sp2 && dist < 1300 && o.vy <= 0 && anti < 0.05 + lv * 0.3) { this.plan([fwd, DOWN, DOWN | fwd | HP, 0], 0, 30); return; }
      if (dist < 1500 && anti < 0.08 + lv * 0.27) { this.plan([back | HP, 0], 0, 20); return; }
    }
    // Defend against attacks and incoming bags.
    const projectile = g.proj.find(p => p.owner !== this.i && Math.abs(p.x - me.x) < 1800
      && (p.x - me.x) * p.vx <= 0);
    const threatened = (o.st === 'attack' && dist < 1500) || projectile;
    const incoming = CHARACTERS[o.char].moves[projectile?.move || o.mv];
    const repeated = threatened && this.habits.repeats(projectile?.move || o.mv, g.frame);
    // Sometimes slip a close attack with the ESQUIVA (double tap back) instead of blocking.
    if (threatened && o.st === 'attack' && dist < 1500 && r < (0.06 + lv * 0.1) * (profile.dodge || 1)) {
      this.plan([back, 0, 0, back, 0], 0, 24);
      return;
    }
    // ARMADURA (PATADA DO MONSTRO): steps into a close attack and takes the blow.
    if ((char.moves.sp4?.armor || char.moves.sp4?.counter) && o.st === 'attack' && dist < 1500 && r < 0.08 + lv * 0.2) {
      this.plan([DOWN, DOWN | back, back | LP, 0], 0, 30); return;
    }
    // CHUTE TORNADO / PARAFUSO over a sweep: jumps it and kicks back.
    if (char.moves.sp4?.hop && o.st === 'attack' && dist < 1600 && CHARACTERS[o.char].moves[o.mv]?.height === 'low' && r < 0.1 + lv * 0.3) {
      this.plan([DOWN, DOWN | back, back | LP, 0], 0, 30); return;
    }
    const guard = (0.35 + lv * 0.45) * (profile.guard || 1) + (repeated ? lv * 0.13 : 0);
    if (threatened && r < Math.min(0.92, guard)) {
      const low = incoming?.height === 'low';
      this.plan([], back | (low ? DOWN : 0), react + 6);
      return;
    }
    // SUPER MÁXIMO with the three levels full (SUPER + SOCO+): straight out, or out of a special
    // that connected for the harder CPUs.
    const maxMv = CHARACTERS[me.char].moves.max;
    if (maxMv && me.meter >= 3000 && (me.char === 'flash' ? dist < 2800 : me.char === 'arthur' ? dist < 3500 : me.char === 'lula' ? o.y === 0
      : me.char === 'anderon' ? dist < 2300 : me.char === 'kazaa' ? dist < 2500 : me.char === 'jorge' ? dist < 3800 : true)) {
      if (lv > 0.5 && dist < 1500 && r < 0.3) { this.plan([LP | HP, ...new Array(16).fill(0), SUP | HP], 0, 18 - Math.round(lv * 8)); return; }
      if (r < 0.5) { this.plan([SUP | HP, 0], 0, 20); return; }
    }
    // Saving is a match strategy, not a new coin toss every few frames.
    // Healers prefer to take their recovery while the opponent is far away.
    const heal = !!char.moves.super.heal;
    const save = maxMv && !heal && lv >= 0.5 && (this.finalBoss || this.saveForMax)
      && g.timer > 12 && (g.round < 3 || me.meter >= 2300)
      && (me.hp > me.maxHp * 0.24 || !g.wins[1 - this.i]);
    if (save && me.meter < 3000 && dist > 3100 && !projectile && r < 0.12 && g.frame - this.lastTaunt > 400) {
      this.lastTaunt = g.frame;
      return this.plan([TAUNT], 0, 65);
    }
    if (!save && me.meter >= 1000) {
      // Harder CPUs: special, then CANCELAR NO SUPER when it connects (supers that strike).
      if (lv > 0.5 && dist < 1500 && !['anderon', 'davidson', 'flash'].includes(me.char) && r < 0.3) {
        this.plan([LP | HP, ...new Array(16).fill(0), SUP], 0, 18 - Math.round(lv * 8));
        return;
      }
      if ((me.char === 'anderon' || me.char === 'davidson' ? me.hp < me.maxHp * 0.75 : me.char === 'trump' ? dist < 2300 : me.char === 'lula' ? dist < 1500 : me.char === 'arthur' ? dist < 2200 : me.char === 'kazaa' ? dist < 2500 : me.char === 'jorge' ? dist < 1900 : me.char !== 'hotmonster' || dist < 3000) && r < (heal && dist > 1800 ? 0.95 : 0.5)) {
        this.plan([SUP, 0], 0, 20);
        return;
      }
    }
    r = this.rnd();
    // LATERAL (Arthur): the throw-in comes down at mid to long range.
    if (char.moves.sp4?.projectile && dist > 1900 && dist < 3600 && r < 0.14 && g.frame - this.lastShot >= SHOT_GAP) {
      this.lastShot = g.frame; this.plan([DOWN, DOWN | back, back | LP, 0], 0, 30); return;
    }
    if (dist > 2400) {
      if (this.canShoot(char, g) && r < 0.2) { this.lastShot = g.frame; this.plan([DOWN, DOWN | fwd, fwd, fwd | LP, 0], 0, 25); return; }
      if (me.char === 'flash' && dist < 3000 && r < 0.25) { this.plan([DOWN, DOWN | fwd, fwd, fwd | LP, 0], 0, 20); return; }
      if (this.rnd() < 0.12 * (profile.jump || 1)) { this.plan([UP | fwd], 0, 30); return; }
      this.plan([], fwd, react + 10);
      return;
    }
    if (dist > 950) {
      const actions = [['walk', 42 * pressure], ['jump', 12 * (profile.jump || 1)]];
      if (this.canShoot(char, g)) actions.push(['shot', 10 * (profile.shot || 1)]);
      if (dist < 1700) actions.push(['run', 10 * (profile.run || 1)]);
      if (dist < 1900) actions.push(['fly', 7], ['star', 7]);
      if (dist < 1500 && char.moves.sp3 && (!char.moves.sp3.projectile || g.frame - this.lastShot >= SHOT_GAP))
        actions.push(['low', 8 * (profile.low || 1)]);
      const fourth = char.moves.sp4;
      if (fourth && !fourth.projectile && !fourth.counter && (fourth.height === 'high' ? dist > 1300 : dist < 1500))
        actions.push(['fourth', 8 * (profile.fourth || 1)]);
      if (dist < 1500 && !char.moves.special.projectile) actions.push(['special', profile.special || 6]);
      this.lastAction = choose(actions, r, this.lastAction);
      switch (this.lastAction) {
        case 'jump': return this.plan([UP | fwd, ...Array(15).fill(0), ...AIR], 0, 25);
        case 'shot':
          this.lastShot = g.frame;
          return this.plan([DOWN, DOWN | fwd, fwd, fwd | HP, 0], 0, 20);
        case 'run': return this.plan([fwd, 0, fwd, 0, 0, 0, this.rnd() < 0.5 ? LK : HP, 0], 0, 30);
        case 'fly': return this.plan([EX1, 0], 0, 30);
        case 'star': return this.plan([EX2, 0], 0, 30);
        case 'low':
          if (char.moves.sp3.projectile) this.lastShot = g.frame;
          return this.plan([DOWN, DOWN | back, back | LK, 0], 0, 30);
        case 'fourth': return this.plan([DOWN, DOWN | back, back | LP, 0], 0, 30);
        case 'special': return this.plan([LP | HP, 0], 0, 30);
        default: return this.plan([], fwd, react);
      }
    }
    // Close range: pick an attack or a combo.
    const combos = [
      [LP, 0, 0, 0, 0, 0, LP, 0, 0, 0, 0, HP],
      [LP, 0, 0, 0, 0, 0, LP, 0, 0, 0, 0, 0, LP, 0, 0, 0, 0, 0, LP],  // four-punch string
      [LP, 0, 0, 0, 0, 0, LP, 0, 0, 0, 0, EX2],
      [LK, 0, 0, 0, 0, 0, 0, HP],
      [DOWN | LK, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN | HK],
      [LP, DOWN, DOWN | fwd, fwd, fwd | LP],
      [HP], [HK], [DOWN | HP], [DOWN | HK], [LP], [LK],
      // CRUZADO into the special; the overhead kick against a crouching opponent.
      [fwd | HP, ...new Array(13).fill(0), LP | HP], [fwd | LK],
    ];
    // Each fighter's own sequence, and the crouching uppercut launcher with an air kick.
    const z = (n, v = 0) => new Array(n).fill(v);
    const own = {
      hotmonster: [LP, ...z(7), LP, ...z(7), HP, ...z(14), LP | HP],
      flash: [HP, ...z(18), HP, ...z(8), ...z(22, UP | fwd), 0, ...AIR],
      genildo: [LK, ...z(8), LK, ...z(8), HP, ...z(24), LP | HP],
      anderon: [HP, ...z(16), HK, ...z(14), ...z(16, UP | fwd), 0, ...AIR],
      hgl: [LK, ...z(8), HP, ...z(16), ...z(16, UP | fwd), 0, ...AIR],
      davidson: [LK, ...z(10), HK, ...z(16), ...z(16, UP | fwd), 0, ...AIR],
    }[me.char];
    const first = char.targets?.[0];
    const keys = { LP, HP, LK, HK };
    const signature = own || (first && [
      ...Array.from({length: first.minChain + 1}, () => [keys[first.from.toUpperCase()], ...z(9)]).flat(),
      keys[first.btn],
    ]);
    if (signature) {
      combos.push(signature, signature);
      if (profile.preferCombo) combos.push(signature);
    }
    if (o.st === 'crouch' || (o.st === 'block' && o.guardLow)) combos.push([fwd | LK], [fwd | LK]);
    // Fourth string: CHUTE+, CHUTE+, CHUTE+ (see CHARACTERS[*].targets, Q4).
    if (char.moves.q1) combos.push([HK, ...z(12), HK, ...z(14), HK]);
    // Second string: the heavy kick finisher (see CHARACTERS[*].targets).
    const t2 = (CHARACTERS[me.char].targets || [])[1];
    if (t2) {
      const B = { LP, HP, LK, HK };
      const first = Array(Math.max(1, t2.minChain + 1)).fill(0).flatMap(() => [B[t2.from.toUpperCase()], ...z(8)]);
      combos.push([...first, B[t2.btn]]);
    }
    // Third string: crouching kick, then SOCO+ (see CHARACTERS[*].targets).
    combos.push([DOWN | LK, ...z(8, DOWN), HP]);
    // Low game: crouching jab into the strong low kick.
    combos.push([DOWN | LP, ...z(8, DOWN), DOWN | HK, ...z(6, DOWN)]);
    // AGARRÃO when right next to the opponent (and they are not jumping).
    if (RULES.throws && dist < 700 && o.y === 0) combos.push([fwd | HP], [fwd | HP]);
    combos.push([LP, ...z(14), DOWN | HP, ...z(20, DOWN), ...z(16, UP | fwd), 0, ...AIR]);
    if (r < Math.min(0.92, (0.25 + lv * 0.5) * pressure)) {
      const c = combos[Math.floor(this.rnd() * combos.length)];
      this.plan(c, 0, 18 - Math.round(lv * 8));
    } else if (r < 0.85) {
      this.plan([], back, react);
    } else {
      this.plan([UP | back], 0, 30);
    }
  }
}
