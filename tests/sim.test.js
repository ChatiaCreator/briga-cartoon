import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, checksum } from '../src/sim/game.js';
import { LP, HP, LK, HK, SUP, EX1, EX2, TAUNT, LEFT, RIGHT, DOWN, UP } from '../src/sim/bits.js';
import * as moves from '../src/sim/moves.js';
import { RULES, iniciar } from '../src/sim/fighter.js';

// AGARRÃO is switched off in the game for now; its tests switch it on while they run.
function throwsOn(t) { RULES.throws = true; t.after(() => { RULES.throws = false; }); }

function run(g, frames, fn) {
  for (let i = 0; i < frames; i++) step(g, fn ? fn(g.frame, g) : [0, 0]);
}
function toFight(g) { while (g.phase !== 'fight') step(g, [0, 0]); }
// Walk P1 into range of P2.
function approach(g, dist = 700) {
  let n = 0;
  while (g.f[1].x - g.f[0].x > dist && n++ < 300) step(g, [RIGHT, 0]);
}
// Press a button for one frame then release, then idle for `after` frames.
function tap(g, bits, p = 0, after = 30) {
  const ins = [0, 0]; ins[p] = bits; step(g, ins);
  run(g, after);
}

test('intro then fight, timer counts down', () => {
  const g = createGame(['hotmonster', 'flash']);
  assert.equal(g.phase, 'intro');
  toFight(g);
  const t = g.timer;
  run(g, 61);
  assert.equal(g.timer, t - 1);
});

test('jab hits in range and deals damage', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g);
  const hp = g.f[1].hp;
  tap(g, LP);
  assert.equal(g.f[1].hp, hp - 40);
  assert.ok(g.f[0].meter > 0);
});

test('holding back blocks', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g);
  const hp = g.f[1].hp;
  // P2 faces left, so "back" for P2 is RIGHT.
  step(g, [HP, RIGHT]);
  run(g, 30, () => [0, RIGHT]);
  assert.equal(g.f[1].hp, hp);
});

test('low attack must be crouch-blocked', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g);
  const hp = g.f[1].hp;
  step(g, [DOWN | LK, RIGHT]);
  run(g, 30, () => [DOWN, RIGHT]);
  assert.ok(g.f[1].hp < hp, 'standing block should not stop a low');
});

test('combo: jab cancels into special, damage scales', () => {
  const g = createGame(['flash', 'hotmonster']);
  toFight(g); approach(g, 600);
  const hp = g.f[1].hp;
  step(g, [LP, 0]);
  // Inputs during the jab: quarter circle forward + punch.
  const seq = [DOWN, DOWN, DOWN | RIGHT, RIGHT, RIGHT | LP];
  for (const s of seq) step(g, [s, 0]);
  run(g, 60);
  assert.equal(g.f[0].mv === '' || g.f[0].st !== 'attack', true);
  const dealt = hp - g.f[1].hp;
  assert.ok(dealt > 40 + 50, `combo dealt ${dealt}`);
});

test('Hotmonster special throws a dog food bag that hits', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  const hp = g.f[1].hp;
  const seq = [DOWN, DOWN | RIGHT, RIGHT, RIGHT | LP];
  for (const s of seq) step(g, [s, 0]);
  let sawProj = false;
  for (let i = 0; i < 80; i++) { step(g, [0, 0]); if (g.proj.length) sawProj = true; }
  assert.ok(sawProj);
  assert.ok(g.f[1].hp < hp, 'bag should hit at mid range');
});

test('LP+HP shortcut also does the special', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  step(g, [LP | HP, 0]);
  assert.equal(g.f[0].mv, 'special');
});

test('Flash super needs full meter and gives the GARRA buff', () => {
  const g = createGame(['flash', 'hotmonster']);
  toFight(g);
  step(g, [SUP, 0]);
  assert.notEqual(g.f[0].mv, 'super');
  run(g, 10);
  g.f[0].meter = 1000;
  step(g, [SUP, 0]);
  assert.equal(g.f[0].mv, 'super');
  assert.equal(g.f[0].meter, 0);
  run(g, 110);
  assert.ok(g.f[0].buff > 0);
  // Buffed jab does 50% more.
  approach(g);
  const hp = g.f[1].hp;
  tap(g, LP);
  assert.equal(hp - g.f[1].hp, 60);
});

test('Hotmonster super rains bags on the opponent', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  g.f[0].meter = 1000;
  const hp = g.f[1].hp;
  step(g, [SUP, 0]);
  run(g, 200);
  assert.ok(hp - g.f[1].hp >= 200, `rain dealt ${hp - g.f[1].hp}`);
});

test('crouching CHUTE+ is the RASTEIRA: a sweep that knocks down, blocked crouching', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g);
  const hp = g.f[1].hp;
  step(g, [DOWN | HK, 0]);
  let fell = false;
  for (let i = 0; i < 40; i++) { step(g, [DOWN, 0]); if (g.f[1].st === 'fall' || g.f[1].st === 'down') fell = true; }
  assert.ok(g.f[1].hp < hp, 'it hits');
  assert.ok(fell, 'it knocks down');
  assert.equal(g.f[1].hitKind, 'low');
});

test('back + CHUTE is the CHUTE BAIXO: hits low (a standing block does not stop it)', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 650);
  const hp = g.f[1].hp;
  step(g, [LEFT | LK, 0]);
  assert.equal(g.f[0].mv, 'low');
  // P2 holds back (standing block) the whole time.
  run(g, 30, () => [0, RIGHT]);
  assert.ok(g.f[1].hp < hp, 'it hits through a standing block');
});

test('PROVOCAR gains super meter when it is not interrupted', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  const meter = g.f[0].meter;
  step(g, [TAUNT, 0]);
  assert.equal(g.f[0].mv, 'taunt');
  run(g, 80);
  assert.equal(g.f[0].meter, meter + moves.CHARACTERS.hotmonster.moves.taunt.taunt);
  assert.equal(g.f[0].st, 'idle');
});

test('AGARRÃO is off: forward + SOCO+ up close is the CRUZADO, not a throw', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 600);
  step(g, [RIGHT | HP, 0]);
  assert.equal(g.f[0].mv, 'cross');
  run(g, 8);
  assert.notEqual(g.f[1].st, 'thrown');
});

test('jumping works and lands', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  let maxY = 0;
  for (let i = 0; i < 80; i++) { step(g, [i < 10 ? UP : 0, 0]); maxY = Math.max(maxY, g.f[0].y); } // up held: a full jump
  assert.ok(maxY > 1500);
  assert.equal(g.f[0].y, 0);
  assert.equal(g.f[0].st, 'idle');
});

test('KO ends the round and best of 3 ends the match', () => {
  const g = createGame(['hotmonster', 'flash']);
  for (let r = 0; r < 2; r++) {
    toFight(g);
    g.f[1].hp = 1;
    approach(g);
    tap(g, LP, 0, 5);
    assert.equal(g.phase, 'ko');
    run(g, 400);
  }
  assert.equal(g.wins[0], 2);
  assert.equal(g.phase, 'matchEnd');
  assert.equal(g.matchWinner, 0);
});

test('time over gives the round to who has more health', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  g.f[0].hp -= 10;
  run(g, 99 * 60 + 200);
  assert.equal(g.wins[1], 1);
});

test('fighters cannot walk through each other or off the stage', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  run(g, 200, () => [RIGHT, 0]);
  assert.ok(g.f[1].x - g.f[0].x >= 500);
  run(g, 400, () => [LEFT, LEFT]);
  assert.ok(g.f[0].x >= -4200);
});

test('determinism: same random inputs give the same checksum', () => {
  function sim(seed) {
    let s = seed;
    const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 16);
    const g = createGame(['hotmonster', 'flash']);
    const hashes = [];
    for (let i = 0; i < 6000; i++) {
      step(g, [rnd() & 511, rnd() & 511]);
      if (i % 100 === 0) hashes.push(checksum(g));
    }
    return { hashes, g };
  }
  const a = sim(42), b = sim(42), c = sim(7);
  assert.deepEqual(a.hashes, b.hashes);
  assert.notDeepEqual(a.hashes, c.hashes);
  // Every number in the state must be an integer (floats could desync between browsers).
  const check = (o, path) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'number') assert.ok(Number.isInteger(v), `${path}.${k} = ${v}`);
      else if (v && typeof v === 'object') check(v, `${path}.${k}`);
    }
  };
  check(a.g, 'g');
});

test('Genildo special fires a bullet that crosses the stage and hits', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g);
  const hp = g.f[1].hp;
  step(g, [LP | HP, 0]);
  assert.equal(g.f[0].mv, 'special');
  let bullet = null;
  for (let i = 0; i < 80; i++) {
    step(g, [0, 0]);
    bullet = bullet || g.proj.find((p) => p.kind === 'bullet');
  }
  assert.ok(bullet, 'a bullet was fired');
  assert.equal(bullet.vy, 0, 'bullets fly straight');
  assert.ok(g.f[1].hp < hp, 'the shot should hit from full screen');
});

test('Genildo super fires a five-shot burst', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g);
  g.f[0].meter = 1000;
  const shots = new Set();
  step(g, [SUP, 0]);
  for (let i = 0; i < 200; i++) { step(g, [0, 0]); for (const p of g.proj) shots.add(p.id); }
  assert.equal(shots.size, 5);
});

test('VOADORA travels forward and ESTRELA knocks down', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  const x0 = g.f[0].x;
  step(g, [EX1, 0]);
  assert.equal(g.f[0].mv, 'fk');
  run(g, 12);
  assert.ok(g.f[0].x - x0 > 300, 'VOADORA should move forward');
  run(g, 60);
  approach(g, 1200);
  step(g, [EX2, 0]);
  let fell = false;
  for (let i = 0; i < 60; i++) { step(g, [0, 0]); if (g.f[1].st === 'fall' || g.f[1].st === 'down') fell = true; }
  assert.ok(fell, 'ESTRELA should knock down');
});

test('ESQUIVA: double tap back slips back and a jab passes through', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 650);
  // A single tap back is just a step back.
  step(g, [LEFT, 0]); step(g, [0, 0]);
  assert.notEqual(g.f[0].mv, 'dodge');
  run(g, 20);
  const x0 = g.f[0].x, hp = g.f[0].hp;
  // P2 jabs while P1 taps back twice.
  step(g, [LEFT, LP]); step(g, [0, 0]); step(g, [0, 0]); step(g, [LEFT, 0]);
  assert.equal(g.f[0].mv, 'dodge');
  assert.ok(g.f[0].inv > 0, 'untouchable while slipping');
  run(g, 30);
  assert.equal(g.f[0].hp, hp, 'the jab should whiff during the dodge');
  assert.ok(x0 - g.f[0].x > 400, `dodge moved ${x0 - g.f[0].x} mm back`);
  assert.equal(g.f[0].st, 'idle');
});

// Presses `bits` once, then waits `wait` frames (inputs held in `hold` meanwhile).
function seq(g, steps) {
  for (const [bits, wait, hold = 0] of steps) { step(g, [bits, 0]); run(g, wait, () => [hold, 0]); }
}
const comboHits = (g) => g.f[1].combo;

test('Hotmonster FÚRIA DO MONSTRO: SOCO, SOCO, SOCO+ smashes, bounces, special follows up', () => {
  const g = createGame(['hotmonster', 'genildo']);
  toFight(g); approach(g, 650);
  const hp = g.f[1].hp, seen = new Set();
  const watch = (bits) => { step(g, [bits, 0]); for (const e of g.events) seen.add(e.t); };
  for (const [bits, wait] of [[LP, 7], [LP, 7], [HP, 14], [LP | HP, 70]]) {
    watch(bits);
    for (let i = 0; i < wait; i++) watch(0);
  }
  assert.ok(seen.has('target'), 'SOCO, SOCO, SOCO+ goes into the finisher');
  assert.ok(seen.has('bounce'), 'the smash bounces off the ground');
  assert.ok(hp - g.f[1].hp >= 230, `dealt ${hp - g.f[1].hp}`);
});

test('Flash UPPER RELÂMPAGO: SOCO+, SOCO+ launches, jump and air kick juggle', () => {
  const g = createGame(['flash', 'genildo']);
  toFight(g); approach(g, 650);
  seq(g, [[HP, 18], [HP, 8]]);
  assert.equal(g.f[0].mv, 'tc');
  run(g, 10);
  assert.equal(g.f[1].st, 'fall');
  assert.equal(g.f[1].jug, 3);
  const hp = g.f[1].hp;
  run(g, 22, () => [UP | RIGHT, 0]);
  assert.ok(g.f[0].st === 'air', 'jumped after the launch');
  seq(g, [[HK, 40]]);
  assert.ok(g.f[1].hp < hp, 'air kick juggles the falling opponent');
});

test('Genildo ENQUADRO: CHUTE, CHUTE, SOCO+ launches into a shot', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g); approach(g, 650);
  const hp = g.f[1].hp;
  seq(g, [[LK, 12], [LK, 12], [HP, 24], [LP | HP, 60]]);
  assert.ok(hp - g.f[1].hp >= 220, `dealt ${hp - g.f[1].hp}`);
});

test('juggles are limited: no hits left means attacks pass through', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g);
  const d = g.f[1];
  Object.assign(d, { st: 'fall', y: 600, vy: 0, jug: 0 });
  const hp = d.hp;
  step(g, [LP | HP, 0]);
  for (let i = 0; i < 40 && d.st === 'fall'; i++) { d.vy = 0; d.y = 600; step(g, [0, 0]); }
  assert.equal(d.hp, hp, 'shot passes through a fighter with no juggle hits left');
});

test('Anderson super advances, hits once and spends one bar without healing', () => {
  const g = createGame(['anderon', 'flash']);
  toFight(g);
  approach(g, 1600);
  const [attacker, target] = g.f;
  const start = attacker.x;
  attacker.hp = 500;
  attacker.meter = 1000;
  step(g, [SUP, 0]);
  assert.equal(attacker.mv, 'super');
  assert.equal(attacker.meter, 0);
  run(g, 150);
  assert.ok(attacker.x > start);
  assert.equal(target.hp, target.maxHp - 230);
  assert.equal(attacker.hp, 500);
});

test('Anderon special ARMADA travels and knocks down', () => {
  const g = createGame(['anderon', 'genildo']);
  toFight(g); approach(g, 1300);
  step(g, [LP | HP, 0]);
  assert.equal(g.f[0].mv, 'special');
  let fell = false;
  for (let i = 0; i < 50; i++) { step(g, [0, 0]); if (g.f[1].st === 'fall' || g.f[1].st === 'down') fell = true; }
  assert.ok(fell);
});

test('HGL super throws the screwdriver across the stage and knocks down', () => {
  const g = createGame(['hgl', 'flash']);
  toFight(g);
  g.f[0].meter = 1000;
  const hp = g.f[1].hp;
  step(g, [SUP, 0]);
  let saw = false, fell = false;
  for (let i = 0; i < 140; i++) {
    step(g, [0, 0]);
    if (g.proj.some((p) => p.kind === 'screwdriver')) saw = true;
    if (g.f[1].st === 'fall' || g.f[1].st === 'down') fell = true;
  }
  assert.ok(saw, 'a screwdriver was thrown');
  assert.ok(fell, 'it knocks down');
  assert.ok(hp - g.f[1].hp >= 200, `dealt ${hp - g.f[1].hp}`);
});

test('HGL special CARRINHO slides under a bullet and must be blocked low', () => {
  const g = createGame(['hgl', 'genildo']);
  toFight(g); approach(g, 1800);
  step(g, [0, LP | HP]);         // Genildo fires
  run(g, 8);
  const hp = g.f[0].hp;
  step(g, [LP | HP, 0]);         // HGL slides
  run(g, 20);
  assert.equal(g.f[0].hp, hp, 'the bullet passed over the slide');
  // Standing block does not stop it.
  const g2 = createGame(['hgl', 'flash']);
  toFight(g2); approach(g2, 1200);
  const hp2 = g2.f[1].hp;
  step(g2, [LP | HP, RIGHT]);
  run(g2, 40, () => [0, RIGHT]);
  assert.ok(g2.f[1].hp < hp2, 'standing block should not stop the slide');
});

test('AGARRÃO: forward + SOCO+ up close throws the opponent behind and knocks down', (t) => {
  throwsOn(t);
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 600);
  const hp = g.f[1].hp, x0 = g.f[0].x;
  step(g, [RIGHT | HP, 0]);
  assert.equal(g.f[0].mv, 'throw');
  run(g, 8);
  assert.equal(g.f[1].st, 'thrown');
  run(g, 70);
  assert.equal(g.f[1].hp, hp - 130);
  assert.ok(g.f[1].x < x0, 'landed on the other side of the thrower');
  assert.ok(['down', 'rise'].includes(g.f[1].st), g.f[1].st);
  run(g, 120);
  assert.equal(g.f[0].st, 'idle');
  assert.equal(g.f[0].facing, -1, 'the thrower turns to face the opponent');
});

test('AGARRÃO: blocking does not stop it, pressing SOCO+ right away escapes', (t) => {
  throwsOn(t);
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 600);
  const hp = g.f[1].hp;
  step(g, [RIGHT | HP, RIGHT]);            // P2 holds back (block) — still grabbed
  run(g, 6, () => [0, RIGHT]);
  assert.equal(g.f[1].st, 'thrown');
  step(g, [0, HP]);                         // escape
  run(g, 30);
  assert.equal(g.f[1].hp, hp, 'escaped without damage');
  assert.notEqual(g.f[1].st, 'thrown');
  assert.ok(g.f[1].x - g.f[0].x >= 500, 'pushed apart');
});

test('Each fighter has their own AGARRÃO: dumped in front (BAIANA) or struck into the air (CLINCH)', (t) => {
  throwsOn(t);
  // Anderson: double-leg takedown, the opponent goes down in front of him.
  const g = createGame(['anderon', 'flash']);
  toFight(g); approach(g, 600);
  const hp = g.f[1].hp;
  step(g, [RIGHT | HP, 0]);
  run(g, 8);
  assert.equal(g.f[1].st, 'thrown');
  assert.equal(g.f[1].x - g.f[0].x, moves.CHARACTERS.anderon.moves.throw.throw.hold, 'held at arm\'s length');
  run(g, 40);
  assert.equal(g.f[1].hp, hp - 130);
  assert.ok(g.f[1].x > g.f[0].x, 'stays in front of the thrower');
  assert.ok(['down', 'rise'].includes(g.f[1].st), g.f[1].st);
  // Genildo: clinch, two knees (they cannot finish), then the uppercut launches.
  const g2 = createGame(['genildo', 'hotmonster']);
  toFight(g2); approach(g2, 600);
  const hp2 = g2.f[1].hp;
  step(g2, [RIGHT | HP, 0]);
  run(g2, 50);
  assert.equal(g2.f[1].st, 'thrown');
  assert.equal(g2.f[1].hp, hp2 - 60, 'two knees landed');
  run(g2, 60); // the knees' hit-stop holds the clock a little
  assert.equal(g2.f[1].hp, hp2 - 130);
  assert.ok(['fall', 'down'].includes(g2.f[1].st), g2.f[1].st);
  run(g2, 60);
  assert.equal(g2.f[0].st, 'idle');
  assert.ok(['down', 'rise', 'idle'].includes(g2.f[1].st), g2.f[1].st);
  const k = createGame(['genildo', 'hotmonster']);
  toFight(k); approach(k, 600);
  k.f[1].hp = 40;
  step(k, [RIGHT | HP, 0]);
  run(k, 50);
  assert.equal(k.f[1].hp, 1, 'the knees leave them at 1');
  run(k, 120);
  assert.ok(k.f[1].ko, 'the uppercut finishes');
});

test('AGARRÃO: too far away it whiffs and leaves the thrower open', (t) => {
  throwsOn(t);
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 1500);
  step(g, [RIGHT | HP, 0]);
  assert.notEqual(g.f[0].mv, 'throw', 'out of range: a normal strong punch instead');
  const g2 = createGame(['hotmonster', 'flash']);
  toFight(g2); approach(g2, 600);
  step(g2, [UP, 0]); step(g2, [0, UP]); run(g2, 3);     // P2 jumps
  step(g2, [RIGHT | HP, 0]);
  assert.notEqual(g2.f[1].st, 'thrown', 'airborne opponents cannot be grabbed');
});

test('Davidson super BASEADO GIGANTE heals; special CHAPA GIRATÓRIA knocks down', () => {
  const g = createGame(['davidson', 'flash']);
  toFight(g);
  g.f[0].hp = 500; g.f[0].meter = 1000;
  step(g, [SUP, 0]);
  assert.equal(g.f[0].mv, 'super');
  run(g, 200);
  assert.equal(g.f[0].hp, 500 + 16 * 20);
  const g2 = createGame(['davidson', 'genildo']);
  toFight(g2); approach(g2, 1300);
  step(g2, [LP | HP, 0]);
  let fell = false;
  for (let i = 0; i < 50; i++) { step(g2, [0, 0]); if (['fall', 'down'].includes(g2.f[1].st)) fell = true; }
  assert.ok(fell);
});

test('every fighter has a second signature string that knocks down', () => {
  const B = { LP, HP, LK, HK };
  for (const id of ['hotmonster', 'flash', 'genildo', 'anderon', 'hgl', 'davidson', 'trump', 'lula', 'hallsmonster', 'gustavo', 'arthur', 'kazaa']) {
    const g = createGame([id, 'genildo']);
    toFight(g); approach(g, 650);
    const t2 = moves.CHARACTERS[id].targets[1];
    let saw = false, down = false;
    const press = (bits, n) => { step(g, [bits, 0]); for (let i = 0; i < n; i++) { step(g, [0, 0]); if (g.events.some((e) => e.t === 'target')) saw = true; if (['fall', 'down'].includes(g.f[1].st)) down = true; } };
    for (let k = 0; k <= t2.minChain; k++) press(B[t2.from.toUpperCase()], 8);
    press(B[t2.btn], 60);
    assert.ok(saw, `${id}: the finisher came out`);
    assert.ok(down, `${id}: knocked down`);
  }
});

// Presses each button `gap` frames after the previous one (held `hold`), and reports the
// biggest combo the opponent took and whether a signature finisher came out.
function combo(g, presses, gap = 10, hold = 0) {
  let best = 0, target = false;
  const watch = (bits) => {
    step(g, [bits | hold, 0]);
    best = Math.max(best, g.f[1].combo);
    if (g.events.some((e) => e.t === 'target')) target = true;
  };
  for (const bits of presses) { watch(bits); for (let i = 0; i < gap; i++) watch(0); }
  for (let i = 0; i < 70; i++) watch(0);
  return { best, target };
}

test('special wins over a signature string that shares its button (Flash: SOCO+ then LP+HP)', () => {
  const g = createGame(['flash', 'genildo']);
  toFight(g); approach(g, 650);
  step(g, [HP, 0]); run(g, 12);
  step(g, [LP | HP, 0]);
  run(g, 8); // the cancel happens when the hit-stop ends
  assert.equal(g.f[0].mv, 'special', 'the shortcut gives the special, not UPPER RELÂMPAGO');
});

test('combo step-in: every signature string still connects when it starts with a jab', () => {
  const B = { LP, HP, LK, HK };
  for (const id of ['hotmonster', 'flash', 'genildo', 'anderon', 'hgl', 'davidson', 'trump', 'lula', 'hallsmonster', 'gustavo', 'arthur', 'kazaa']) {
    // (The third string starts crouching: tested on its own, holding down. The fourth's last step starts
    // from q1: the whole string is tested on its own.)
    for (const t of moves.CHARACTERS[id].targets.filter((x) => x.from !== 'clk' && B[x.from.toUpperCase()])) {
      const g = createGame([id, 'genildo']);
      toFight(g); approach(g, 650);
      const presses = [LP, ...Array(t.minChain + 1).fill(B[t.from.toUpperCase()]), B[t.btn]];
      const r = combo(g, presses);
      assert.ok(r.target, `${id} ${t.to}: the finisher came out`);
      assert.equal(r.best, presses.length, `${id} jab > ${t.from}x${t.minChain + 1} > ${t.btn}: every hit connects`);
    }
  }
});

test('jab, strong punch, special connects for everyone (the README combo)', () => {
  for (const id of ['hotmonster', 'flash', 'genildo', 'anderon', 'hgl', 'davidson', 'trump', 'lula', 'hallsmonster', 'gustavo', 'arthur', 'kazaa']) {
    const g = createGame([id, 'genildo']);
    toFight(g); approach(g, 650);
    const r = combo(g, [LP, HP, LP | HP]);
    assert.equal(r.best, 3, `${id}: SOCO > SOCO+ > especial`);
  }
});

test('air combo: launcher, jump after them, then SOCO > CHUTE > CHUTE+ in the air', () => {
  for (const id of ['hotmonster', 'flash', 'genildo', 'anderon', 'hgl', 'davidson', 'trump', 'lula', 'hallsmonster', 'gustavo', 'arthur', 'kazaa']) {
    const g = createGame([id, 'genildo']);
    toFight(g); approach(g, 650);
    step(g, [DOWN | HP, 0]);
    run(g, 6, () => [DOWN, 0]);
    // Hold up-forward through the hit-stop: jumps after the launched opponent.
    run(g, 20, () => [UP | RIGHT, 0]);
    assert.equal(g.f[0].chase, 1, `${id}: chase jump`);
    let best = 0;
    for (const b of [LP, LK, HK]) {
      step(g, [b, 0]);
      for (let i = 0; i < 12; i++) { step(g, [0, 0]); best = Math.max(best, g.f[1].combo); }
    }
    // Trump (the BOSS) is heavy and falls faster: he fits two air hits, not three.
    if (id === 'trump' || id === 'lula') assert.ok(best >= 3, `${id}: launcher + two air hits (got ${best})`);
    else assert.equal(best, 4, `${id}: launcher + three air hits`);
  }
});

test('light attacks chain into each other at most four times', () => {
  const g = createGame(['hotmonster', 'genildo']);
  toFight(g); approach(g, 650);
  let best = 0;
  for (let i = 0; i < 60; i++) { step(g, [i % 3 === 0 ? LP : 0, 0]); best = Math.max(best, g.f[1].combo); }
  assert.ok(best <= 4, `combo of ${best} jabs`);
});

test('Trump (BOSS) super VOCÊ ESTÁ DEMITIDO! blasts the opponent away from mid range', () => {
  const at = (dist, hold = 0) => {
    const g = createGame(['trump', 'genildo']);
    toFight(g);
    g.f[0].x = -dist / 2; g.f[1].x = dist / 2; g.f[0].meter = 1000;
    const hp = g.f[1].hp;
    step(g, [SUP, hold]);
    let far = g.f[1].x, shot = false;
    for (let i = 0; i < 150; i++) { step(g, [0, hold]); far = Math.max(far, g.f[1].x); if (g.events.some((e) => e.t === 'shot')) shot = true; }
    return { dmg: hp - g.f[1].hp, far, shot };
  };
  const mid = at(1800);
  assert.equal(mid.dmg, 240, 'full damage at 1.8 m');
  assert.ok(mid.shot, 'muzzle flash at the finger');
  assert.ok(mid.far > 2800, `thrown far (x ${mid.far})`);
  assert.equal(at(3600).dmg, 0, 'out of reach at 3.6 m');
  assert.ok(at(1800, RIGHT).dmg < 60, 'blocking takes only chip damage');
  assert.ok(moves.CHARACTERS.trump.hp > 1100, 'the boss has more health');
});

test('direction moves: forward + SOCO+ CRUZADO, back + SOCO+ UPPER, forward + CHUTE overhead', () => {
  for (const [held, btn, id] of [[RIGHT, HP, 'cross'], [LEFT, HP, 'upper'], [RIGHT, LK, 'over']]) {
    const g = createGame(['davidson', 'genildo']);
    toFight(g); approach(g, 650);
    step(g, [held | btn, 0]);
    assert.equal(g.f[0].mv, id, id);
  }
});

test('CRUZADO shoves far and cancels into the special', () => {
  const g = createGame(['hotmonster', 'genildo']);
  toFight(g); approach(g, 650);
  const x0 = g.f[1].x;
  step(g, [RIGHT | HP, 0]);
  let special = false, far = 0;
  for (let i = 0; i < 60; i++) {
    step(g, [i === 14 ? LP | HP : 0, 0]);
    if (g.f[0].mv === 'special') special = true;
    far = Math.max(far, g.f[1].x - x0);
  }
  assert.ok(special, 'special came out of the CRUZADO');
  assert.ok(far > 300, `pushed back ${far} mm`);
});

test('UPPER knocks a jumping opponent out of the air', () => {
  let fell = false;
  for (let at = 8; at <= 24 && !fell; at += 2) {
    const g = createGame(['genildo', 'flash']);
    toFight(g); approach(g, 1100);
    // P2 jumps in at P1; P1 answers with back + SOCO+.
    for (let i = 0; i < 80; i++) {
      step(g, [i === at ? LEFT | HP : 0, i === 0 ? UP | LEFT : 0]);
      if (g.f[1].st === 'fall' && g.f[1].combo > 0) fell = true;
    }
  }
  assert.ok(fell, 'the jumper was knocked down');
});

test('overhead kick must be blocked standing: crouching block does not stop it', () => {
  const crouch = createGame(['hgl', 'genildo']);
  toFight(crouch); approach(crouch, 650);
  const hp = crouch.f[1].hp;
  step(crouch, [RIGHT | LK, DOWN | RIGHT]);
  run(crouch, 40, () => [0, DOWN | RIGHT]);
  assert.ok(crouch.f[1].hp < hp, 'hits a crouching blocker');
  const stand = createGame(['hgl', 'genildo']);
  toFight(stand); approach(stand, 650);
  const hp2 = stand.f[1].hp;
  step(stand, [RIGHT | LK, RIGHT]);
  run(stand, 40, () => [0, RIGHT]);
  assert.equal(stand.f[1].hp, hp2, 'blocked standing');
});

test('Lula (BOSS) super FAZ O L! throws whoever is close, even behind him', () => {
  for (const side of [1, -1]) {
    const g = createGame(['lula', 'genildo']);
    toFight(g);
    g.f[0].x = 0; g.f[1].x = side * 900; g.f[0].meter = 1000;
    if (side < 0) g.f[0].facing = 1; // opponent behind him
    const hp = g.f[1].hp;
    step(g, [SUP, 0]);
    let wave = false, far = 0;
    for (let i = 0; i < 150; i++) { step(g, [0, 0]); if (g.events.some((e) => e.t === 'wave')) wave = true; far = Math.max(far, Math.abs(g.f[1].x)); }
    assert.ok(wave, 'wave event');
    assert.equal(hp - g.f[1].hp, 230, `full damage (${side > 0 ? 'front' : 'behind'})`);
    assert.ok(far > 2000, `thrown far (${far})`);
  }
  const g = createGame(['lula', 'genildo']);
  toFight(g); g.f[0].x = -1300; g.f[1].x = 1300; g.f[0].meter = 1000;
  const hp = g.f[1].hp;
  step(g, [SUP, 0]); run(g, 150);
  assert.equal(g.f[1].hp, hp, 'misses from 2.6 m');
});

test('Hallsmonster super CHOCOLATE DA CACAU SHOW! throws a bonbon across the stage that knocks down', () => {
  const g = createGame(['hallsmonster', 'genildo']);
  toFight(g);
  g.f[0].x = -2500; g.f[1].x = 2500; g.f[0].meter = 1000;
  const hp = g.f[1].hp;
  step(g, [SUP, 0]);
  let thrown = false, down = false;
  for (let i = 0; i < 200; i++) {
    step(g, [0, 0]);
    if (g.proj.some((p) => p.kind === 'chocolate')) thrown = true;
    if (['fall', 'down'].includes(g.f[1].st)) down = true;
  }
  assert.ok(thrown, 'the bonbon flew');
  assert.equal(hp - g.f[1].hp, 220, 'full damage from across the stage');
  assert.ok(down, 'knocked down');
});

test('3ª sequência: ↓CHUTE → SOCO+ goes into each fighter\'s own finisher, which knocks down', () => {
  for (const char of Object.keys(moves.CHARACTERS)) {
    const g = createGame([char, 'genildo']);
    toFight(g); approach(g, 650);
    const hp = g.f[1].hp;
    let target = null, fell = false;
    const watch = (bits) => {
      step(g, [bits, 0]);
      for (const e of g.events) if (e.t === 'target') target = e.mv;
      if (g.f[1].st === 'fall') fell = true;
    };
    watch(DOWN | LK);
    for (let i = 0; i < 8; i++) watch(DOWN);
    watch(HP);
    for (let i = 0; i < 40; i++) watch(0);
    assert.equal(target, 'tc3', `${char}: ↓CHUTE → SOCO+ is the third string`);
    assert.ok(fell, `${char}: it knocks down`);
    assert.ok(hp - g.f[1].hp >= 40 + 80, `${char}: dealt ${hp - g.f[1].hp}`);
  }
});

test('CONTRA-ATAQUE: a jab that lands during the opponent\'s start-up deals 25% more', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g);
  const hp = g.f[1].hp;
  let counter = false;
  step(g, [LP, HK]); // P2 starts a slow kick, P1's jab lands first
  for (let i = 0; i < 30; i++) { step(g, [0, 0]); for (const e of g.events) if (e.t === 'hit' && e.f === 1 && e.counter) counter = true; }
  assert.ok(counter, 'the hit is a CONTRA-ATAQUE');
  assert.equal(g.f[1].hp, hp - 50);
  // A normal jab (P2 standing still) is not.
  const g2 = createGame(['hotmonster', 'flash']);
  toFight(g2); approach(g2);
  const hp2 = g2.f[1].hp;
  tap(g2, LP);
  assert.equal(g2.f[1].hp, hp2 - 40);
});

test('PULINHO: up let go right away is a low, short hop', () => {
  const air = (holdUp) => {
    const g = createGame(['hotmonster', 'flash']);
    toFight(g);
    let maxY = 0, frames = 0;
    for (let i = 0; i < 90; i++) { step(g, [i < holdUp ? UP : 0, 0]); maxY = Math.max(maxY, g.f[0].y); if (g.f[0].y > 0) frames++; }
    return { maxY, frames };
  };
  const hop = air(2), jump = air(10);
  assert.ok(hop.maxY < jump.maxY * 0.65, `hop ${hop.maxY} vs jump ${jump.maxY}`);
  assert.ok(hop.frames < jump.frames * 0.8, `hop ${hop.frames} vs jump ${jump.frames} frames`);
});

test('jump-in combo: PULINHO, air CHUTE+, land, close SOCO+, special', () => {
  for (const char of ['hotmonster', 'genildo', 'lula']) {
    const g = createGame([char, 'flash']);
    toFight(g); approach(g, 1300);
    let best = 0, saw = new Set();
    const watch = (bits) => { step(g, [bits, 0]); best = Math.max(best, g.f[1].combo); for (const e of g.events) if (e.t === 'move') saw.add(e.mv); };
    watch(UP | RIGHT); watch(UP | RIGHT); // tap up-forward: hop in
    let k = 0;
    while (g.f[0].st !== 'air' && k++ < 10) watch(RIGHT);
    // Air CHUTE+ on the way down, close SOCO+ as soon as he lands, then the special.
    k = 0;
    while (g.f[0].vy > 20 && k++ < 40) watch(0);
    watch(HK);
    k = 0;
    while (g.f[0].y > 0 && k++ < 40) watch(0);
    watch(HP);
    for (let i = 0; i < 9; i++) watch(0);
    watch(LP | HP);
    for (let i = 0; i < 60; i++) watch(0);
    assert.ok(saw.has('jhk') && saw.has('nhp') && saw.has('special'), `${char}: moves ${[...saw]}`);
    assert.ok(best >= 3, `${char}: combo of ${best}`);
  }
});

test('CANCELAR NO SUPER: a special that connects goes into the super, which still hits', () => {
  for (const char of ['lula', 'hotmonster', 'genildo', 'gustavo', 'trump', 'hgl', 'hallsmonster', 'arthur', 'kazaa']) { // (supers that strike)
    const g = createGame([char, 'flash']);
    toFight(g); approach(g, char === 'hotmonster' ? 1300 : 650);
    g.f[0].meter = 1000;
    let best = 0, superAt = -1;
    step(g, [LP | HP, 0]);
    for (let i = 0; i < 120; i++) {
      // SUPER pressed as soon as the special has connected.
      step(g, [g.f[0].mv === 'special' && g.f[0].hit && superAt < 0 ? SUP : 0, 0]);
      if (g.f[0].mv === 'super' && superAt < 0) superAt = i;
      best = Math.max(best, g.f[1].combo);
    }
    for (let i = 0; i < 200; i++) { step(g, [0, 0]); best = Math.max(best, g.f[1].combo); }
    assert.ok(superAt >= 0, `${char}: the super came out of the special`);
    assert.ok(best >= 2, `${char}: special + super combo of ${best}`);
  }
});

test('Arthur super VOADORA! flies across to the opponent from mid range and knocks them far', () => {
  const g = createGame(['arthur', 'genildo']);
  toFight(g);
  g.f[0].x = -1000; g.f[1].x = 1000; g.f[0].meter = 1000;
  const hp = g.f[1].hp;
  step(g, [SUP, 0]);
  let down = false;
  for (let i = 0; i < 150; i++) { step(g, [0, 0]); if (['fall', 'down'].includes(g.f[1].st)) down = true; }
  assert.equal(hp - g.f[1].hp, 230, 'full damage from 2 m away');
  assert.ok(down, 'knocked down');
  // Too far: the kick lands short.
  const g2 = createGame(['arthur', 'genildo']);
  toFight(g2); g2.f[0].x = -2000; g2.f[1].x = 2000; g2.f[0].meter = 1000;
  const hp2 = g2.f[1].hp;
  step(g2, [SUP, 0]); run(g2, 150);
  assert.equal(g2.f[1].hp, hp2, 'misses from 4 m');
});

test('KaZaA super BUG NO SISTEMA! steals the opponent\'s life from mid range', () => {
  const g = createGame(['kazaa', 'genildo']);
  toFight(g);
  g.f[0].x = -1100; g.f[1].x = 1100; g.f[0].meter = 1000;
  g.f[0].hp = 500;
  const hp = g.f[1].hp;
  step(g, [SUP, 0]);
  let heal = 0, glitch = false;
  for (let i = 0; i < 150; i++) {
    step(g, [0, 0]);
    for (const e of g.events) { if (e.t === 'heal' && e.f === 0) heal += e.amount; if (e.t === 'glitch') glitch = true; }
  }
  const taken = hp - g.f[1].hp;
  assert.equal(taken, 200, 'full damage from 2.2 m away');
  assert.equal(g.f[0].hp, 500 + taken, 'KaZaA heals what he took');
  assert.equal(heal, taken);
  assert.ok(glitch, 'the glitch was shown');
  // Never heals past full life.
  const g2 = createGame(['kazaa', 'genildo']);
  toFight(g2); g2.f[0].x = -800; g2.f[1].x = 800; g2.f[0].meter = 1000; g2.f[0].hp = 950;
  step(g2, [SUP, 0]); run(g2, 150);
  assert.equal(g2.f[0].hp, 1000);
});

test('super meter: three levels, kept between rounds; the super spends one level', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g); approach(g);
  for (let i = 0; i < 400 && g.f[0].meter < 3000; i++) { g.f[1].hp = g.f[1].maxHp; tap(g, LP, 0, 18); }
  assert.equal(g.f[0].meter, 3000, 'fills up to three levels and stops there');
  g.f[1].hp = 1;
  run(g, 1, () => [LP, 0]); run(g, 400);
  assert.equal(g.round, 2, 'next round');
  assert.ok(g.f[0].meter >= 3000 - 100, `meter kept into round 2 (${g.f[0].meter})`);
  toFight(g);
  g.f[0].meter = 2500;
  step(g, [SUP, 0]); run(g, 4);
  assert.equal(g.f[0].mv, 'super');
  assert.equal(g.f[0].meter, 1500, 'a super spends one level');
});

test('SUPER MÁXIMO: SUPER + SOCO+ with three levels spends them all; alone or short it is the super', () => {
  const tries = [
    { meter: 3000, ins: [SUP | HP], mv: 'max', left: 0 },
    { meter: 3000, ins: [SUP, HP], mv: 'max', left: 0 },      // SOCO+ a frame late
    { meter: 3000, ins: [HP, SUP], mv: 'max', left: 0 },      // SOCO+ a frame early
    { meter: 3000, ins: [SUP], mv: 'super', left: 2000 },     // SUPER alone
    { meter: 2999, ins: [SUP | HP], mv: 'super', left: 1999 }, // not full: the normal super
  ];
  for (const t of tries) {
    const g = createGame(['arthur', 'genildo']);
    toFight(g); g.f[0].x = -1500; g.f[1].x = 1500; g.f[0].meter = t.meter;
    for (const b of t.ins) step(g, [b, 0]);
    run(g, 3);
    assert.equal(g.f[0].mv, t.mv, `${t.ins.join('+')} at ${t.meter}`);
    assert.equal(g.f[0].meter, t.left);
  }
});

test('SUPER MÁXIMO of each fighter: about 350 damage from mid range, knocks down (rain excepted)', () => {
  const expect = { hotmonster: [330, 400], flash: [330, 380], lula: [350, 350], hallsmonster: [340, 390], gustavo: [320, 370], arthur: [330, 370],
    genildo: [280, 330], anderon: [230, 230], hgl: [330, 380], davidson: [350, 350], trump: [350, 350], kazaa: [300, 350], jorge: [320, 380] };
  const single = ['lula', 'anderon', 'davidson', 'trump']; // one big blow
  for (const [char, [lo, hi]] of Object.entries(expect)) {
    const g = createGame([char, 'genildo']);
    toFight(g); g.f[0].x = -1000; g.f[1].x = 1000; g.f[0].meter = 3000;
    const hp = g.f[1].hp;
    step(g, [SUP | HP, 0]);
    let hits = 0, down = false;
    for (let i = 0; i < 260; i++) {
      step(g, [0, 0]);
      hits += g.events.filter((e) => e.t === 'hit' && e.f === 1).length;
      if (['fall', 'down'].includes(g.f[1].st)) down = true;
    }
    const dmg = hp - g.f[1].hp;
    assert.ok(dmg >= lo && dmg <= hi, `${char}: ${dmg} damage`);
    if (!single.includes(char)) assert.ok(hits >= 3, `${char}: ${hits} hits`);
    if (char !== 'hotmonster' && char !== 'genildo') assert.ok(down, `${char}: knocked down`);
  }
});

test('Lula SUPER MÁXIMO FAZ O L GIGANTE reaches across the stage but a jump clears it', () => {
  const g = createGame(['lula', 'genildo']);
  toFight(g); g.f[0].x = -4000; g.f[1].x = 1500; g.f[0].meter = 3000;
  const hp = g.f[1].hp;
  step(g, [SUP | HP, 0]); run(g, 150);
  assert.equal(hp - g.f[1].hp, 350, 'hits 5.5 m away');
  const g2 = createGame(['lula', 'genildo']);
  toFight(g2); g2.f[0].x = -1500; g2.f[1].x = 1500; g2.f[0].meter = 3000;
  const hp2 = g2.f[1].hp;
  step(g2, [SUP | HP, 0]);
  // Jumps as the wave comes (the freeze, then the start-up).
  run(g2, 150, () => [0, g2.f[0].sf >= 20 && g2.f[0].sf <= 22 && g2.f[0].mv === 'max' ? UP : 0]);
  assert.equal(g2.f[1].hp, hp2, 'jumped over it');
});

test('SUPER MÁXIMO goes out of a special that connected (CANCELAR NO SUPER)', () => {
  const g = createGame(['arthur', 'genildo']);
  toFight(g); approach(g, 650);
  g.f[0].meter = 3000;
  let maxAt = -1;
  step(g, [LP | HP, 0]);
  for (let i = 0; i < 260; i++) {
    step(g, [g.f[0].mv === 'special' && g.f[0].hit && maxAt < 0 ? SUP | HP : 0, 0]);
    if (g.f[0].mv === 'max' && maxAt < 0) maxAt = i;
  }
  assert.ok(maxAt >= 0, 'the max came out of the special');
  assert.ok(g.f[1].hp < g.f[1].maxHp - 300, `special + max (${g.f[1].maxHp - g.f[1].hp})`);
});

test('Genildo SUPER MÁXIMO OPERAÇÃO POLICIAL: the handcuffs leave the opponent stuck long enough for a combo', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g); g.f[0].x = -800; g.f[1].x = 800; g.f[0].meter = 3000;
  step(g, [SUP | HP, 0]);
  let cuffed = false;
  for (let i = 0; i < 200 && !cuffed; i++) { step(g, [0, 0]); cuffed = g.events.some((e) => e.t === 'cuff'); }
  assert.ok(cuffed, 'handcuffed');
  assert.equal(g.f[1].st, 'hit');
  assert.ok(g.f[1].stun >= 90, `stuck for ${g.f[1].stun} frames`);
  // Genildo walks up and hits again before the opponent is free.
  const hp = g.f[1].hp;
  for (let i = 0; i < 80 && g.f[1].hp === hp; i++) {
    const near = Math.abs(g.f[1].x - g.f[0].x) < 650;
    step(g, [g.f[0].st === 'attack' ? 0 : near ? (i % 2 ? HP : 0) : RIGHT, 0]);
  }
  assert.ok(g.f[1].hp < hp, 'a follow-up hit landed');
});

test('Anderson SUPER MÁXIMO LIGAÇÃO DE VÍDEO heals a lot untouched, then the ARMADA hits', () => {
  const g = createGame(['anderon', 'flash']);
  toFight(g); g.f[0].x = -700; g.f[1].x = 700; g.f[0].meter = 3000; g.f[0].hp = 400;
  const hp = g.f[1].hp;
  step(g, [SUP | HP, 0]);
  // The opponent attacks all through the call.
  run(g, 200, (fr) => [0, fr % 12 === 0 ? LP | HP : 0]);
  assert.ok(g.f[0].hp >= 400 + 280, `healed to ${g.f[0].hp}`);
  assert.ok(g.f[1].hp <= hp - 200, 'the armada hit');
});

test('Davidson SUPER MÁXIMO NUVEM DE FUMAÇA comes out behind the opponent (in front at the wall)', () => {
  for (const [ox, behind] of [[800, true], [4200, false]]) {
    const g = createGame(['davidson', 'flash']);
    toFight(g); g.f[0].x = ox - 1500; g.f[1].x = ox; g.f[0].meter = 3000;
    const hp = g.f[1].hp;
    step(g, [SUP | HP, 0]);
    let side = 0;
    for (let i = 0; i < 200; i++) { step(g, [0, 0]); if (g.f[0].mv === 'max' && g.f[0].sf === 40) side = Math.sign(g.f[0].x - g.f[1].x); }
    assert.equal(side, behind ? 1 : -1, behind ? 'behind' : 'in front, at the wall');
    assert.equal(hp - g.f[1].hp, 350);
  }
});

test('Trump SUPER MÁXIMO MURO NA FRONTEIRA falls on the opponent anywhere; getting out from under it or blocking saves them', () => {
  const g = createGame(['trump', 'flash']);
  toFight(g); g.f[0].x = -4000; g.f[1].x = 1500; g.f[0].meter = 3000;
  const hp = g.f[1].hp;
  step(g, [SUP | HP, 0]); run(g, 200);
  assert.equal(hp - g.f[1].hp, 350, 'hit 5.5 m away');
  const g2 = createGame(['trump', 'flash']);
  toFight(g2); g2.f[0].x = -3500; g2.f[1].x = 0; g2.f[0].meter = 3000;
  const hp2 = g2.f[1].hp;
  step(g2, [SUP | HP, 0]);
  run(g2, 200, () => [0, LEFT]); // walks out from under it (towards Trump)
  assert.equal(g2.f[1].hp, hp2, 'walked out from under it');
  // Holding back blocks it: only the chip damage.
  const g3 = createGame(['trump', 'flash']);
  toFight(g3); g3.f[0].x = -2000; g3.f[1].x = 0; g3.f[0].meter = 3000;
  const hp3 = g3.f[1].hp;
  step(g3, [SUP | HP, 0]);
  run(g3, 200, () => [0, RIGHT]);
  assert.equal(hp3 - g3.f[1].hp, 70, 'blocked: chip only');
});

test('KaZaA SUPER MÁXIMO TELA AZUL DA MORTE: five glitches, the screen crashes, steals all it takes', () => {
  const g = createGame(['kazaa', 'flash']);
  toFight(g); g.f[0].x = -1000; g.f[1].x = 1000; g.f[0].meter = 3000; g.f[0].hp = 300;
  const hp = g.f[1].hp;
  step(g, [SUP | HP, 0]);
  let glitches = 0, bsod = false;
  for (let i = 0; i < 200; i++) { step(g, [0, 0]); for (const e of g.events) { if (e.t === 'glitch') glitches++; if (e.t === 'bsod') bsod = true; } }
  const taken = hp - g.f[1].hp;
  assert.equal(glitches, 5);
  assert.ok(bsod, 'blue screen');
  assert.ok(taken >= 300, `took ${taken}`);
  assert.equal(g.f[0].hp, 300 + taken, 'healed what it took');
});

// Fase C: second and third specials (→↓↘ + soco, ↓↙← + chute).
const SP_CHARS = Object.keys(moves.CHARACTERS);
// Motion for P1 facing right: one direction per frame, the button on the last one.
function motion(g, dirs, btn) { dirs.forEach((d, k) => step(g, [d | (k === dirs.length - 1 ? btn : 0), 0])); }

test('LATERAL: Arthur throws the ball in an arc with ↓↙← + soco (the kick stays the third special)', () => {
  const g = createGame(['arthur', 'genildo']);
  toFight(g); g.f[0].x = -1800; g.f[1].x = 1200;
  motion(g, [DOWN, DOWN | LEFT, LEFT, LEFT], LP);
  assert.equal(g.f[0].mv, 'sp4');
  let hit = false, ball = 0, peak = 0;
  for (let i = 0; i < 90; i++) {
    step(g, [0, 0]);
    for (const p of g.proj) if (p.kind === 'bola') { ball++; peak = Math.max(peak, p.y); }
    if (g.f[1].st === 'hit' || g.f[1].hp < g.f[1].maxHp) hit = true;
  }
  assert.ok(ball > 0, 'a ball was thrown');
  assert.ok(peak > 2000, `it flies in an arc (peak ${peak})`);
  assert.ok(hit, 'it comes down on the opponent at long range');
  const h = createGame(['arthur', 'genildo']);
  toFight(h); h.f[0].x = -1500; h.f[1].x = 1500;
  motion(h, [DOWN, DOWN | LEFT, LEFT, LEFT], LK);
  assert.equal(h.f[0].mv, 'sp3');
});

test('CHUTE TORNADO: Anderson jumps over a sweep with ↓↙← + soco and kicks back', () => {
  const run2 = (tornado) => {
    const g = createGame(['anderon', 'davidson']);
    toFight(g); g.f[0].x = -500; g.f[1].x = 500;
    const a = tornado ? [DOWN, DOWN | LEFT, LEFT, LEFT | LP] : [0, 0, 0, 0];
    const b = [DOWN, DOWN | RIGHT, RIGHT, RIGHT | LK];
    for (let k = 0; k < 4; k++) step(g, [a[k], b[k]]);
    assert.equal(g.f[1].mv, 'sp3');
    if (tornado) assert.equal(g.f[0].mv, 'sp4');
    let aHit = false, bHit = false;
    for (let i = 0; i < 60; i++) {
      step(g, [0, 0]);
      if (g.f[0].hp < g.f[0].maxHp) aHit = true;
      if (g.f[1].hp < g.f[1].maxHp) bHit = true;
    }
    return { aHit, bHit };
  };
  assert.deepEqual(run2(false), { aHit: true, bHit: false }, 'standing still, the sweep lands');
  assert.deepEqual(run2(true), { aHit: false, bHit: true }, 'the tornado jumps it and lands the kick');
});

// ↓↙← + soco for P1 (facing right) while P2 holds `b` every frame; then `frames` more frames.
function sp4Vs(chars, x0, x1, b, frames = 70, during = null) {
  const g = createGame(chars);
  toFight(g); g.f[0].x = x0; g.f[1].x = x1;
  const a = [DOWN, DOWN | LEFT, LEFT, LEFT | LP];
  for (let k = 0; k < 4; k++) step(g, [a[k], b]);
  assert.equal(g.f[0].mv, 'sp4');
  for (let i = 0; i < frames; i++) { step(g, [0, during ? during(i, g) : b]); }
  return g;
}

test('SUPERMAN: Flash leaps from mid range and hits from above (crouching guard does not stop it)', () => {
  const low = sp4Vs(['flash', 'genildo'], -1000, 900, DOWN | RIGHT);
  assert.ok(low.f[1].hp < low.f[1].maxHp, 'crouch-blocking gets hit');
  assert.ok(low.f[0].x > -1000 + 800, 'he travelled far');
  const high = sp4Vs(['flash', 'genildo'], -1000, 900, RIGHT);
  assert.ok(high.f[1].hp >= high.f[1].maxHp - 20, 'blocked standing (only chip damage)');
});

test('PATADA DO MONSTRO: Hotmonster takes a jab during the wind-up and lands the hook anyway', () => {
  const g = sp4Vs(['hotmonster', 'genildo'], -300, 300, 0, 60, (i) => (i === 2 ? LP : 0));
  assert.ok(g.f[0].hp < g.f[0].maxHp, 'the jab hit him');
  assert.ok(g.f[1].hp < g.f[1].maxHp, 'the hook still connected');
  // Without the armour window (a jab before the move starts), the jab would have stopped him.
});

test('GIRO DA VIATURA: Genildo launches the opponent for an air combo', () => {
  const g = createGame(['genildo', 'davidson']);
  toFight(g); g.f[0].x = -400; g.f[1].x = 400;
  const a = [DOWN, DOWN | LEFT, LEFT, LEFT | LP];
  for (let k = 0; k < 4; k++) step(g, [a[k], 0]);
  assert.equal(g.f[0].mv, 'sp4');
  let up = 0;
  for (let i = 0; i < 40; i++) { step(g, [0, 0]); if (g.f[1].st === 'fall' && g.f[1].jug === 3) up = Math.max(up, g.f[1].y); }
  assert.ok(up > 600, `launched high (${up})`);
});

test('PARAFUSO: Davidson goes through the opponent and lands on the other side', () => {
  const hit = sp4Vs(['davidson', 'genildo'], -400, 300, 0);
  assert.ok(hit.f[1].hp < hit.f[1].maxHp, 'it hits on the way');
  const blk = sp4Vs(['davidson', 'genildo'], -400, 300, DOWN | RIGHT);
  assert.ok(blk.f[0].x > blk.f[1].x, `blocked, he ends up behind (${blk.f[0].x} vs ${blk.f[1].x})`);
});

test('FAZ O PIX: Lula takes half a level of the opponent\'s super meter', () => {
  const g = createGame(['lula', 'trump']);
  toFight(g); g.f[0].x = -400; g.f[1].x = 300; g.f[0].meter = 0; g.f[1].meter = 1200;
  const a = [DOWN, DOWN | LEFT, LEFT, LEFT | LP];
  for (let k = 0; k < 4; k++) step(g, [a[k], 0]);
  assert.equal(g.f[0].mv, 'sp4');
  for (let i = 0; i < 40; i++) step(g, [0, 0]);
  assert.ok(g.f[1].hp < g.f[1].maxHp, 'it hit');
  assert.ok(g.f[1].meter <= 760, `the opponent lost meter (${g.f[1].meter})`);
  assert.ok(g.f[0].meter >= 500, `Lula got it (${g.f[0].meter})`);
});

test('DECRETO: blocked, Trump\'s backfist breaks the guard and he moves first', () => {
  const g = sp4Vs(['trump', 'genildo'], -400, 300, RIGHT, 0);
  let broke = false, trumpFree = -1, oppFree = -1;
  for (let i = 0; i < 80; i++) {
    step(g, [0, RIGHT]);
    if (g.f[1].st === 'block' && g.f[1].gb) broke = true;
    if (trumpFree < 0 && g.f[0].st === 'idle') trumpFree = i;
    if (broke && oppFree < 0 && g.f[1].st !== 'block') oppFree = i;
  }
  assert.ok(broke, 'the guard was broken');
  assert.ok(g.f[1].hp < g.f[1].maxHp, 'chip damage');
  assert.ok(trumpFree >= 0 && oppFree >= 0 && trumpFree + 6 <= oppFree, `Trump free at ${trumpFree}, opponent at ${oppFree}`);
});

test('FURACÃO MENTOLADO: Hallsmonster\'s tornado hits three times and knocks down', () => {
  const g = sp4Vs(['hallsmonster', 'genildo'], -400, 300, 0, 0);
  let hits = 0, last = g.f[1].hp, down = false;
  for (let i = 0; i < 70; i++) {
    step(g, [0, 0]);
    if (g.f[1].hp < last) { hits++; last = g.f[1].hp; }
    if (g.f[1].st === 'fall' || g.f[1].st === 'down') down = true;
  }
  assert.equal(hits, 3);
  assert.ok(down, 'the last one knocks down');
});

test('VOLEIO: Gustavo\'s jumping kick does 50% more on someone in the air', () => {
  const dmgOn = (air) => {
    const g = createGame(['gustavo', 'genildo']);
    toFight(g); g.f[0].x = -400; g.f[1].x = 300;
    const a = [DOWN, DOWN | LEFT, LEFT, LEFT | LP];
    for (let k = 0; k < 4; k++) step(g, [a[k], 0]);
    if (air) { g.f[1].st = 'air'; g.f[1].y = 700; g.f[1].vy = 60; g.f[1].vx = 0; }
    for (let i = 0; i < 40; i++) step(g, [0, 0]);
    return g.f[1].maxHp - g.f[1].hp;
  };
  const ground = dmgOn(false), air = dmgOn(true);
  assert.ok(ground > 0 && air >= Math.trunc(ground * 1.4), `ground ${ground}, air ${air}`);
});

test('P2P: KaZaA comes back behind the opponent and hits', () => {
  const g = sp4Vs(['kazaa', 'genildo'], -800, 300, 0, 0);
  let behind = false;
  for (let i = 0; i < 50; i++) { step(g, [0, 0]); if (g.f[0].x > g.f[1].x) behind = true; }
  assert.ok(behind, 'he reappeared on the other side');
  assert.ok(g.f[1].hp < g.f[1].maxHp, 'the backfist hit');
});

test('GARANTIA: HGL catches a blow during the stance and answers with the uppercut', () => {
  const g = createGame(['hgl', 'genildo']);
  toFight(g); g.f[0].x = -300; g.f[1].x = 300;
  const a = [DOWN, DOWN | LEFT, LEFT, LEFT | LP];
  for (let k = 0; k < 4; k++) step(g, [a[k], 0]);
  assert.equal(g.f[0].mv, 'sp4');
  step(g, [0, HP]);
  let countered = false;
  for (let i = 0; i < 60; i++) { step(g, [0, 0]); if (g.f[0].mv === 'sp4c') countered = true; }
  assert.ok(countered, 'the counter came out');
  assert.equal(g.f[0].hp, g.f[0].maxHp, 'HGL took no damage');
  assert.ok(g.f[1].hp < g.f[1].maxHp, 'the uppercut hit');
});

test('MARTELO PUNK: Jorge\'s axe kick bounces the opponent off the floor', () => {
  const g = sp4Vs(['jorge', 'genildo'], -400, 300, 0, 0);
  let bounced = false;
  for (let i = 0; i < 60; i++) { step(g, [0, 0]); if (g.f[1].bounce > 0) bounced = true; }
  assert.ok(g.f[1].hp < g.f[1].maxHp, 'it hit');
  assert.ok(bounced, 'a floor bounce is pending');
});

test('→↓↘ + soco is the second special, ↓↙← + chute the third; the shortcut with a direction too', () => {
  for (const char of SP_CHARS) {
    const tries = [
      [[RIGHT, DOWN, DOWN | RIGHT, DOWN | RIGHT], LP, 'sp2'],
      [[RIGHT, DOWN | RIGHT, DOWN | RIGHT], HP, 'sp2'],
      [[DOWN, DOWN | LEFT, LEFT, LEFT], LK, 'sp3'],
      [[RIGHT, RIGHT], LP | HP, 'sp2'],
      [[LEFT, LEFT], LP | HP, 'sp3'],
      [[DOWN, DOWN | RIGHT, RIGHT, RIGHT], LP, 'special'],
      [[0, 0], LP | HP, 'special'],
    ];
    for (const [dirs, btn, want] of tries) {
      const g = createGame([char, 'genildo']);
      toFight(g); g.f[0].x = -1500; g.f[1].x = 1500;
      motion(g, dirs, btn);
      assert.equal(g.f[0].mv, want, `${char}: ${dirs.join(',')} + ${btn}`);
    }
    // Walking forward and then crouching with a punch is still the crouching punch.
    const g = createGame([char, 'genildo']);
    toFight(g); g.f[0].x = -1500; g.f[1].x = 1500;
    motion(g, [RIGHT, RIGHT, DOWN, DOWN], LP);
    assert.equal(g.f[0].mv, 'clp', `${char}: forward, down + soco`);
  }
});

test('second special knocks a jumping opponent out of the air (anti-air) and knocks down', () => {
  for (const char of SP_CHARS) {
    const g = createGame([char, 'genildo']);
    toFight(g); g.f[0].x = -1000; g.f[1].x = 600;
    // P2 jumps in with a kick; P1 does the rising special as they come down.
    let done = false, down = false;
    for (let i = 0; i < 120; i++) {
      const o = g.f[1];
      const p2 = i === 0 ? UP | LEFT : o.st === 'air' && o.sf === 12 ? HK : 0;
      const close = !done && o.st !== 'idle' && o.y > 0 && o.vy <= 0 && Math.abs(o.x - g.f[0].x) < 1250;
      if (close) { done = true; motion(g, [RIGHT, DOWN, DOWN | RIGHT], HP); continue; }
      step(g, [0, p2]);
      if (['fall', 'down'].includes(g.f[1].st)) down = true;
    }
    assert.ok(done, `${char}: did the special`);
    assert.ok(down, `${char}: knocked the jumper down`);
  }
});

test('third special: sweeps, the low shot and the tyre must be blocked crouching; MARTELO standing', () => {
  for (const char of SP_CHARS) {
    const m = moves.CHARACTERS[char].moves.sp3;
    if (m.height === 'mid') continue; // (Flash's CHUTE RELÂMPAGO: blocked either way)
    const g = createGame([char, 'genildo']);
    toFight(g); approach(g, 800);
    const hp = g.f[1].hp;
    const block = m.height === 'high' ? DOWN | RIGHT : RIGHT; // P2 faces left: RIGHT is back
    step(g, [LEFT | LP | HP, block]); // back + the shortcut
    assert.equal(g.f[0].mv, 'sp3', char);
    run(g, 150, () => [0, block]);
    assert.ok(g.f[1].hp < hp - 50, `${char}: ${m.name} gets through the wrong block (${hp - g.f[1].hp})`);
  }
});

test('Flash CHUTE RELÂMPAGO hits three times and knocks down', () => {
  const g = createGame(['flash', 'genildo']);
  toFight(g); approach(g, 800);
  step(g, [LEFT | LP | HP, 0]);
  let hits = 0, down = false;
  for (let i = 0; i < 100; i++) { step(g, [0, 0]); hits += g.events.filter((e) => e.t === 'hit' && e.f === 1).length; if (['fall', 'down'].includes(g.f[1].st)) down = true; }
  assert.equal(hits, 3);
  assert.ok(down);
});

test('Gustavo CANETA slides through and comes out behind the opponent', () => {
  const g = createGame(['gustavo', 'genildo']);
  toFight(g); g.f[0].x = -500; g.f[1].x = 500;
  const hp = g.f[1].hp;
  step(g, [LEFT | LP | HP, 0]);
  assert.equal(g.f[0].mv, 'sp3');
  run(g, 80);
  assert.ok(g.f[0].x > g.f[1].x, `behind (${g.f[0].x} vs ${g.f[1].x})`);
  assert.equal(hp - g.f[1].hp, 90);
});

test('Lula DISCURSO pushes the opponent far; long-range specials (golf ball, POP-UP) reach', () => {
  const g = createGame(['lula', 'genildo']);
  toFight(g); g.f[0].x = -600; g.f[1].x = 600;
  step(g, [LEFT | LP | HP, 0]);
  let shout = false;
  for (let i = 0; i < 100; i++) { step(g, [0, 0]); if (g.events.some((e) => e.t === 'shout')) shout = true; }
  assert.ok(shout);
  assert.ok(g.f[1].x - g.f[0].x > 2000, `pushed away (${g.f[1].x - g.f[0].x})`);
  for (const [char, dist] of [['trump', 2400], ['kazaa', 3000]]) {
    const g2 = createGame([char, 'genildo']);
    toFight(g2); g2.f[0].x = -dist / 2; g2.f[1].x = dist / 2;
    const hp = g2.f[1].hp;
    step(g2, [LEFT | LP | HP, 0]); run(g2, 160);
    assert.ok(g2.f[1].hp < hp, `${char}: hits from ${dist / 1000} m`);
  }
});

test('Jorge: POWER CHORD reaches across the stage, PARAFUSO INFERNAL hits three times, SHOW DE ROCK reaches far', () => {
  // POWER CHORD: the wave of sound hits from 3.5 m.
  const g = createGame(['jorge', 'genildo']);
  toFight(g); g.f[0].x = -1750; g.f[1].x = 1750;
  const hp = g.f[1].hp;
  step(g, [LP | HP, 0]);
  assert.equal(g.f[0].mv, 'special');
  let riff = false;
  for (let i = 0; i < 120; i++) { step(g, [0, 0]); if (g.events.some((e) => e.t === 'riff')) riff = true; }
  assert.ok(riff, 'the chord rings out');
  assert.ok(g.f[1].hp < hp, `POWER CHORD hits from 3.5 m (${hp - g.f[1].hp})`);
  // PARAFUSO INFERNAL: three kicks moving in, the last knocks down.
  const g2 = createGame(['jorge', 'genildo']);
  toFight(g2); g2.f[0].x = -800; g2.f[1].x = 800; g2.f[0].meter = 1000;
  const hp2 = g2.f[1].hp;
  step(g2, [SUP, 0]);
  let hits = 0, down = false;
  for (let i = 0; i < 160; i++) { step(g2, [0, 0]); hits += g2.events.filter((e) => e.t === 'hit' && e.f === 1).length; if (['fall', 'down'].includes(g2.f[1].st)) down = true; }
  assert.equal(hits, 3, 'three kicks');
  assert.ok(down, 'knocked down');
  assert.ok(hp2 - g2.f[1].hp >= 220, `super damage ${hp2 - g2.f[1].hp}`);
  // SHOW DE ROCK: from 3.5 m away; the amplifiers and the smashed guitar are shown.
  const g3 = createGame(['jorge', 'genildo']);
  toFight(g3); g3.f[0].x = -1750; g3.f[1].x = 1750; g3.f[0].meter = 3000;
  const hp3 = g3.f[1].hp;
  step(g3, [SUP | HP, 0]);
  const seen = new Set();
  for (let i = 0; i < 200; i++) { step(g3, [0, 0]); for (const e of g3.events) seen.add(e.t); }
  assert.ok(hp3 - g3.f[1].hp >= 300, `SHOW DE ROCK from 3.5 m (${hp3 - g3.f[1].hp})`);
  assert.ok(seen.has('amp') && seen.has('smash') && seen.has('riff'), [...seen].join(','));
});

test('Jorge GUITARRADA: SOCO+, SOCO+, SOCO+ hits three times and SOLO FINAL knocks down', () => {
  const g = createGame(['jorge', 'genildo']);
  toFight(g); approach(g, 650);
  const seen = [];
  let best = 0, down = false;
  const watch = (bits) => {
    step(g, [bits, 0]);
    best = Math.max(best, g.f[1].combo);
    if (!seen.includes(g.f[0].mv) && g.f[0].st === 'attack') seen.push(g.f[0].mv);
    if (['fall', 'down'].includes(g.f[1].st)) down = true;
  };
  for (const bits of [HP, HP, HP]) { watch(bits); for (let i = 0; i < 14; i++) watch(0); }
  for (let i = 0; i < 80; i++) watch(0);
  assert.ok(seen.includes('gt1') && seen.includes('gt2'), 'both guitar swings came out: ' + seen.join(','));
  assert.equal(best, 3, 'every hit connects');
  assert.ok(down, 'SOLO FINAL knocks down');
});

test('CORRIDINHA: tapping forward twice runs in, and a jab can cut it short', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g);
  // A single tap forward is just a step.
  step(g, [RIGHT, 0]); step(g, [0, 0]);
  assert.notEqual(g.f[0].mv, 'run');
  run(g, 20);
  const x0 = g.f[0].x;
  step(g, [RIGHT, 0]); step(g, [0, 0]); step(g, [RIGHT, 0]);
  assert.equal(g.f[0].mv, 'run');
  run(g, 25);
  const ran = g.f[0].x - x0;
  assert.ok(ran > 600 && ran < 900, `ran ${ran} mm`);
  assert.equal(g.f[0].st, 'idle');
  // Cut short: a jab a few frames into the run comes out right away.
  step(g, [RIGHT, 0]); step(g, [0, 0]); step(g, [RIGHT, 0]);
  run(g, 4);
  step(g, [LP, 0]);
  assert.equal(g.f[0].mv, 'lp');
});

test('RASTEIRA DESLIZANTE: CORRIDINHA + CHUTE slides in low and knocks down', () => {
  const g = createGame(['genildo', 'flash']);
  toFight(g); approach(g, 1500);
  const hp = g.f[1].hp;
  step(g, [RIGHT, 0]); step(g, [0, 0]); step(g, [RIGHT, 0]);
  run(g, 5);
  step(g, [LK, 0]);
  assert.equal(g.f[0].mv, 'slide');
  let down = false;
  for (let i = 0; i < 40; i++) { step(g, [0, 0]); if (['fall', 'down'].includes(g.f[1].st)) down = true; }
  assert.ok(g.f[1].hp < hp, 'the slide connects');
  assert.ok(down, 'and knocks down');
  // Blocked crouching it is punishable: the slider is still recovering when the blocker is free.
  const h = createGame(['genildo', 'flash']);
  toFight(h); approach(h, 1500);
  step(h, [RIGHT, DOWN | RIGHT]); step(h, [0, DOWN | RIGHT]); step(h, [RIGHT, DOWN | RIGHT]);
  run(h, 5, () => [0, DOWN | RIGHT]);
  step(h, [LK, DOWN | RIGHT]);
  let blocked = false, gap = 0;
  for (let i = 0; i < 60; i++) {
    step(h, [0, DOWN | RIGHT]);
    if (h.f[1].st === 'block') blocked = true;
    if (blocked && h.f[1].st !== 'block' && h.f[0].st === 'attack') gap++;
  }
  assert.ok(blocked, 'blocked crouching');
  assert.ok(gap >= 6, `the blocker is free ${gap} frames before the slide ends`);
});

test('LEVANTAR ROLANDO: knocked down, holding back rolls away untouchable and gets up sooner', () => {
  const g = createGame(['hotmonster', 'flash']);
  toFight(g); approach(g, 800);
  step(g, [DOWN | HK, 0]);
  while (g.f[1].st !== 'down') step(g, [0, 0]);
  const x0 = g.f[1].x;
  // P2 faces left: back is RIGHT.
  let f = 0, rolled = false;
  while (g.f[1].st !== 'idle' && f++ < 100) {
    step(g, [0, RIGHT]);
    if (g.f[1].st === 'roll') { rolled = true; assert.ok(g.f[1].inv > 0, 'untouchable while rolling'); }
  }
  assert.ok(rolled, 'rolled');
  assert.ok(f < 40, `up after ${f} frames (lying still takes 58)`);
  assert.ok(g.f[1].x - x0 > 800, `rolled ${g.f[1].x - x0} mm away`);
  assert.equal(g.f[1].inv, 0, 'no invincibility left once up');
  // Forward rolls past the opponent and turns round.
  const h = createGame(['hotmonster', 'flash']);
  toFight(h); approach(h, 800);
  step(h, [DOWN | HK, 0]);
  while (h.f[1].st !== 'down') step(h, [0, 0]);
  h.f[0].x = h.f[1].x - 450;
  while (h.f[1].st !== 'idle') step(h, [0, LEFT]);
  step(h, [0, 0]); step(h, [0, 0]);
  assert.ok(h.f[1].x < h.f[0].x, 'ended on the other side');
  assert.equal(h.f[1].facing, 1, 'and faces the opponent');
});

test('4ª sequência: CHUTE+, CHUTE+, CHUTE+ hits three times and knocks down (every fighter that has it)', () => {
  const chars = Object.keys(moves.CHARACTERS).filter((c) => moves.CHARACTERS[c].moves.q1);
  assert.ok(chars.length >= 4);
  for (const c of chars) {
    const g = createGame([c, 'genildo']);
    toFight(g); approach(g, 700);
    const seen = [];
    let best = 0, down = false;
    const watch = (bits) => {
      step(g, [bits, 0]);
      best = Math.max(best, g.f[1].combo);
      if (!seen.includes(g.f[0].mv) && g.f[0].st === 'attack') seen.push(g.f[0].mv);
      if (['fall', 'down'].includes(g.f[1].st)) down = true;
    };
    for (const bits of [HK, HK, HK]) { watch(bits); for (let i = 0; i < 16; i++) watch(0); }
    for (let i = 0; i < 90; i++) watch(0);
    assert.ok(seen.includes('q1') && seen.includes('q2'), `${c}: both came out: ${seen.join(',')}`);
    assert.equal(best, 3, `${c}: every hit connects`);
    assert.ok(down, `${c}: the last one knocks down`);
  }
});

test('IMPACTO: every blow has its own whole-number feel, heavy ones freeze longer', () => {
  for (const [id, c] of Object.entries(moves.CHARACTERS)) {
    for (const [mv, m] of Object.entries(c.moves)) {
      if (!m.dmg || mv === 'throw') continue;
      for (const f of [m.feel, m.finish?.feel].filter(Boolean).concat(m.feel ? [] : [{}])) {
        for (const k of ['stop', 'ang', 'kick', 'sparks']) assert.ok(Number.isInteger(f[k]), `${id} ${mv} ${k}`);
        assert.ok(f.stop >= 5 && f.stop <= 21, `${id} ${mv} stop ${f.stop}`);
      }
      if (m.finish) assert.ok(m.finish.feel.stop > m.feel.stop, `${id} ${mv}: the last blow hits harder`);
    }
    assert.ok(c.moves.hp.feel.stop > c.moves.lp.feel.stop, id);
  }
  const C = moves.CHARACTERS;
  assert.ok(C.trump.moves.hp.feel.stop > C.flash.moves.hp.feel.stop, 'heavier fighter, longer freeze');
});

test('IMPACTO: the freeze on a hit is the move\'s own', () => {
  for (const [btn, mv] of [[LP, 'lp'], [LK, 'lk']]) {
    const g = createGame(['trump', 'flash']);
    toFight(g); approach(g, 560);
    step(g, [btn, 0]);
    for (let i = 0; i < 20 && !g.hitstop; i++) step(g, [0, 0]);
    assert.equal(g.hitstop, moves.CHARACTERS.trump.moves[mv].feel.stop);
  }
});

test('CONTATO: no hit box reaches past where the blow touches, and every ground blow still lands up close', async () => {
  const { TOQUE } = await import('../src/sim/alcance.js');
  const { semContato } = await import('../src/sim/contato.js');
  for (const [id, c] of Object.entries(moves.CHARACTERS)) {
    for (const [mv, m] of Object.entries(c.moves)) {
      if (semContato(id, mv, m)) continue;
      const t = TOQUE[id]?.[mv];
      assert.ok(Number.isInteger(t), `${id}.${mv}: run node tools/golpes/contato.mjs --gravar`);
      assert.ok(m.box[2] + 260 <= Math.max(640, t + 60), `${id}.${mv}`);
      assert.ok(m.box[2] > m.box[0] && m.box[2] + 260 > 520, `${id}.${mv}`);
    }
  }
});

test('CONTATO: an opening blow glides in to touch, and stays put when it cannot get there', () => {
  const at = (dist) => {
    const g = createGame(['lula', 'flash']);
    toFight(g); g.f[0].x = -dist / 2; g.f[1].x = dist / 2;
    const x0 = g.f[0].x, hp = g.f[1].hp;
    step(g, [DOWN | HK, 0]); run(g, 24, () => [DOWN, 0]);
    return { moved: g.f[0].x - x0, hit: g.f[1].hp < hp };
  };
  const near = at(1100), far = at(2000);
  assert.ok(near.hit && near.moved > 0, 'glides in and lands');
  assert.ok(!far.hit && far.moved === 0, 'whiffs on the spot');
});

test('bodies found one inside the other slide apart instead of jumping', () => {
  const g = createGame(['flash', 'lula']);
  toFight(g); g.f[0].x = 0; g.f[1].x = 40;
  let most = 0;
  for (let i = 0; i < 20; i++) { const x = g.f.map((f) => f.x); step(g, [0, 0]); g.f.forEach((f, k) => { most = Math.max(most, Math.abs(f.x - x[k])); }); }
  assert.ok(most <= 60, `moved ${most} mm in a frame`);
  assert.ok(Math.abs(g.f[0].x - g.f[1].x) >= 520);
});

test('CONTRA-GOLPE (HGL): the answer reaches whoever set it off from kicking distance', () => {
  for (const dist of [600, 800, 1000]) {
    const g = createGame(['hgl', 'lula']);
    toFight(g); const [f, o] = g.f;
    f.x = 0; o.x = dist;
    Object.assign(f, { st: 'attack', mv: 'sp4', sf: 2, hit: false });
    iniciar(o, 'lk', g, f); // with the glide a real kick has
    const hp = o.hp;
    run(g, 60);
    assert.ok(o.hp < hp, `answers at ${dist} mm`);
  }
});

test('quem cai desliza um pouco no chão e para, sem sair da arena', () => {
  for (const dir of [1, -1]) {
    const g = createGame(['hotmonster', 'flash']);
    while (g.phase !== 'fight') step(g, [0, 0]);
    const f = g.f[1];
    Object.assign(f, { st: 'fall', x: 0, y: 200, vx: 35 * dir, vy: 0, sf: 0, jug: 0, bounce: 0 });
    while (f.st === 'fall') step(g, [0, 0]);
    assert.equal(f.st, 'down');
    const x = f.x;
    for (let i = 0; i < 20; i++) step(g, [0, 0]);
    const slid = (f.x - x) * dir;
    assert.ok(slid > 40 && slid < 160, `deslizou ${slid} mm`);
    assert.equal(f.vx + 0, 0);
    const rest = f.x;
    for (let i = 0; i < 15; i++) step(g, [0, 0]);
    assert.equal(f.x, rest);
  }
});

test('atingido de novo no ar, ou quicando, o corpo não volta à pose em pé', async () => {
  const { poseFor } = await import('../src/render/poses.js');
  const g = createGame(['hotmonster', 'flash']);
  const f = { ...g.f[1], st: 'fall', sf: 0, y: 1, vy: 125, hitKind: 'head', hitRank: 2, ko: false };
  const first = poseFor({ ...f, fallFrom: 0 }, g, 0).clipTime, again = poseFor({ ...f, fallFrom: 1 }, g, 0).clipTime;
  assert.ok(again > first + 0.5);
});

test('golpe fraco repetido: o próximo só sai quando o braço ou a perna começa a voltar', () => {
  for (const [bit, mv] of [[LP, 'lp'], [LK, 'lk']]) for (const id of Object.keys(moves.CHARACTERS)) {
    const g = createGame([id, 'genildo']);
    toFight(g); approach(g, 650);
    const m = moves.CHARACTERS[id].moves[mv];
    let sf = 0, repeats = 0;
    for (let i = 0; i < 60; i++) {
      const last = g.f[0].mv === mv ? g.f[0].sf : 0;
      step(g, [i % 5 < 2 ? bit : 0, 0]);
      if (last > 1 && g.events.some((e) => e.t === 'move' && e.f === 0)) { repeats++; sf = last; assert.ok(sf + 1 >= m.startup + m.active + 2, `${id} ${mv}: saiu no quadro ${sf}`); }
    }
    assert.ok(repeats > 0, `${id} ${mv}`);
  }
});

test('botões saem na ordem: SOCO, SOCO, SOCO+ rápido não pula o segundo SOCO nem vira especial', () => {
  const g = createGame(['hotmonster', 'genildo']);
  toFight(g); approach(g, 650);
  const out = [];
  for (const b of [LP, LP, HP]) { for (let i = 0; i < 11; i++) { step(g, [i === 0 ? b : 0, 0]); for (const e of g.events) if (e.t === 'move' && e.f === 0) out.push(e.mv); } }
  for (let i = 0; i < 20; i++) { step(g, [0, 0]); for (const e of g.events) if (e.t === 'move' && e.f === 0) out.push(e.mv); }
  assert.deepEqual(out.slice(0, 3), ['lp', 'lp', 'tc']);
});
