// Character stats and move frame data. Units: millimetres and frames (60 per second).
// box = [forwardStart, heightStart, forwardEnd, heightEnd], relative to the fighter's feet.
// rank: 1 light, 2 heavy, 3 special, 4 super. A move that connected can be cancelled into
// a move of equal (lights only) or higher rank.
// max: the SUPER MÁXIMO (SUPER + SOCO+ with the three meter levels full). hits/win: several blows
// (start of each after the start-up, frames each lasts); finish: what the last blow, or the last
// shot of a burst, changes (more damage, knocks down and throws).
// height: 'mid' (any block), 'low' (crouch block only), 'high' (stand block only).
// targets: each fighter's own button sequence. After `from` connects (hit or block) and was
// repeated at least `minChain` times, pressing `btn` goes straight into the finisher `to`.

import { porImpacto } from './impacto.js';
import { porContato } from './contato.js';

const normals = {
  lp:  { rank: 1, startup: 5, active: 3, recovery: 10, dmg: 40, hitstun: 17, blockstun: 13, push: 120, height: 'mid', box: [120, 1200, 680, 1500] },
  // SOCO+ up close (see NEAR in fighter.js): quicker and with more hitstun than the far one.
  nhp: { rank: 2, startup: 7, active: 3, recovery: 18, dmg: 80, hitstun: 25, blockstun: 18, push: 150, height: 'mid', box: [100, 1100, 700, 1500] },
  hp:  { rank: 2, startup: 9, active: 4, recovery: 19, dmg: 85, hitstun: 24, blockstun: 19, push: 200, height: 'mid', box: [120, 1150, 800, 1500] },
  lk:  { rank: 1, startup: 7, active: 3, recovery: 12, dmg: 50, hitstun: 17, blockstun: 13, push: 140, height: 'mid', box: [150, 450, 780, 850] },
  hk:  { rank: 2, startup: 11, active: 4, recovery: 24, dmg: 95, hitstun: 26, blockstun: 21, push: 240, height: 'mid', box: [150, 900, 900, 1400] },
  clp: { rank: 1, startup: 5, active: 3, recovery: 9,  dmg: 35, hitstun: 15, blockstun: 11, push: 110, height: 'mid', box: [120, 700, 680, 1000] },
  // Crouching uppercut: launches the opponent into the air (launch = upward speed); hold up
  // to jump after them (jc) and keep hitting while they fall.
  chp: { rank: 2, startup: 6, active: 5, recovery: 18, dmg: 80, hitstun: 20, blockstun: 14, push: 160, height: 'mid', box: [80, 900, 620, 1800], launch: 150, jc: true },
  clk: { rank: 1, startup: 7, active: 3, recovery: 11, dmg: 40, hitstun: 16, blockstun: 12, push: 120, height: 'low', box: [150, 0, 780, 300] },
  // RASTEIRA: spinning sweep on the floor (Mixamo "Leg Sweep") that knocks down. Block it crouching.
  chk: { rank: 2, startup: 9, active: 4, recovery: 22, dmg: 80, hitstun: 0, blockstun: 12, push: 180, height: 'low', box: [150, 0, 950, 320], kd: true },
  jlp: { rank: 1, startup: 5, active: 8, recovery: 0,  dmg: 50, hitstun: 16, blockstun: 11, push: 100, height: 'high', box: [80, 650, 620, 1100], air: true },
  jhp: { rank: 2, startup: 7, active: 6, recovery: 0,  dmg: 80, hitstun: 19, blockstun: 14, push: 140, height: 'high', box: [80, 550, 680, 1100], air: true },
  jlk: { rank: 1, startup: 5, active: 10, recovery: 0, dmg: 50, hitstun: 16, blockstun: 11, push: 100, height: 'high', box: [100, 150, 700, 650], air: true },
  jhk: { rank: 2, startup: 7, active: 8, recovery: 0,  dmg: 85, hitstun: 19, blockstun: 14, push: 140, height: 'high', box: [100, 150, 820, 650], air: true },
  // Extra buttons. travel = [fromFrame, toFrame, mm per frame] moved forward during the move.
  // VOADORA: run-up and jumping kick. Hits high, so it has to be blocked standing.
  fk:  { rank: 2, startup: 18, active: 6, recovery: 16, dmg: 90, hitstun: 22, blockstun: 16, push: 220, height: 'high', box: [150, 900, 950, 1650], travel: [2, 24, 50] },
  // ESTRELA: cartwheel into a kick that knocks down.
  cw:  { rank: 2, startup: 20, active: 6, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 200, height: 'mid', box: [100, 700, 900, 1550], travel: [0, 22, 34], kd: true },
  // AGARRÃO (forward or back + SOCO+ next to the opponent). Can't be blocked; the one grabbed
  // escapes by pressing SOCO+ right away. Each fighter has their own (see grab() below); this
  // default is the shoulder throw: the opponent lands behind the thrower.
  //   kind 'behind': carried over the shoulder, lands `back` mm behind.
  //   kind 'front':  held `hold` mm in front, then dumped on the floor there (the fall
  //                  animation carries the body back).
  //   kind 'launch': held `hold` mm in front, then struck into the air (launch = [up, away]).
  //   land: frames from the grab to the slam; after: frames the thrower needs afterwards;
  //   hits: [[frame after the grab, damage], ...] blows landed while holding (they can't KO).
  throw: { rank: 0, startup: 5, active: 0, recovery: 24, dmg: 130, hitstun: 0, blockstun: 0, push: 0, height: 'mid',
    throw: { kind: 'behind', name: 'ARREMESSO', range: 760, land: 60, after: 28, back: 1300, tech: 10, inv: 70 } },
  // ESQUIVA (tap back twice): ducks and slips back, untouchable for the first 14 frames.
  // No hitbox (it never becomes active); punishable at the end.
  // Direction moves (see chooseMove in fighter.js).
  // CRUZADO (forward + SOCO+): steps in with a cross and shoves the opponent far; cancels into the special.
  cross: { rank: 2, startup: 10, active: 4, recovery: 18, dmg: 90, hitstun: 22, blockstun: 16, push: 330, height: 'mid',
    box: [120, 1100, 950, 1500], travel: [0, 10, 26] },
  // UPPER (back + SOCO+): rising punch against jumps; untouchable for its first frames, knocks a
  // jumping opponent down (anyone hit in the air falls).
  upper: { rank: 2, startup: 7, active: 6, recovery: 22, dmg: 85, hitstun: 20, blockstun: 14, push: 160, height: 'mid',
    box: [60, 1000, 720, 2150], invuln: 6 },
  // CHUTE POR CIMA (forward + CHUTE): slow axe kick that has to be blocked standing.
  // CHUTE BAIXO (back + CHUTE): MMA low kick to the leg, standing. Block it crouching.
  low: { rank: 2, startup: 8, active: 3, recovery: 16, dmg: 70, hitstun: 18, blockstun: 12, push: 160, height: 'low',
    box: [150, 0, 850, 450] },
  // PROVOCAR: taunts the opponent (wide open) and gains super meter at the end.
  taunt: { rank: 0, startup: 70, active: 0, recovery: 0, dmg: 0, hitstun: 0, blockstun: 0, push: 0, height: 'mid', taunt: 150 },
  over: { rank: 2, startup: 18, active: 4, recovery: 18, dmg: 80, hitstun: 20, blockstun: 14, push: 160, height: 'high',
    box: [120, 950, 900, 1750] },
  dodge: { rank: 0, startup: 22, active: 0, recovery: 6, dmg: 0, hitstun: 0, blockstun: 0, push: 0, height: 'mid', invuln: 14, travel: [1, 15, -46] },
  // CORRIDINHA (tap forward twice): a quick run of about 0.7 m. From its 4th frame any attack or a
  // jump cuts it short (see stepAttack); it can't block while running.
  run: { rank: 0, startup: 20, active: 0, recovery: 0, dmg: 0, hitstun: 0, blockstun: 0, push: 0, height: 'mid', travel: [2, 16, 52], stopAt: 560, run: true },
  // RASTEIRA DESLIZANTE (CORRIDINHA + CHUTE or CHUTE+): slides in feet first along the floor and
  // knocks down. Low (block it crouching), and punishable when blocked.
  slide: { rank: 2, startup: 7, active: 10, recovery: 20, dmg: 75, hitstun: 0, blockstun: 12, push: 160, height: 'low',
    box: [100, 0, 900, 380], travel: [0, 17, 38], kd: true, lowBody: true, name: 'RASTEIRA DESLIZANTE' },
};

// Second signature string of each fighter: a heavy kick (from the Motifect martial arts pack)
// that knocks down. Tuned per fighter below.
// A fighter's own AGARRÃO: the default throw with other numbers (see normals.throw).
const grab = (dmg, t) => ({ ...normals.throw, dmg, throw: { ...normals.throw.throw, ...t } });

// Third string of each fighter: ↓CHUTE (crouching kick) then SOCO+, a rising blow out of the
// crouch that knocks down. Named and tuned per fighter below.
const tc3 = (name, extra = {}) => ({ rank: 2, startup: 10, active: 4, recovery: 20, dmg: 95, hitstun: 0, blockstun: 15, push: 230,
  height: 'mid', box: [100, 900, 900, 1600], travel: [0, 10, 18], kd: true, name, ...extra });
const T3 = { from: 'clk', minChain: 0, btn: 'HP', to: 'tc3' };

// Fourth string of each fighter: CHUTE+, CHUTE+, CHUTE+. After the heavy kick (hk) connects, CHUTE+
// goes into q1 (keeps them standing) and CHUTE+ again into q2, which knocks down. Named and
// tuned per fighter below.
const Q4 = [{ from: 'hk', minChain: 0, btn: 'HK', to: 'q1' }, { from: 'q1', minChain: 0, btn: 'HK', to: 'q2' }];
const q1 = (name, extra = {}) => ({ rank: 2, startup: 10, active: 4, recovery: 18, dmg: 65, hitstun: 26, blockstun: 14, push: 110,
  height: 'mid', box: [120, 800, 900, 1500], name, ...extra });
const q2 = (name, extra = {}) => ({ rank: 2, startup: 18, active: 5, recovery: 24, dmg: 110, hitstun: 0, blockstun: 18, push: 220,
  height: 'mid', box: [100, 700, 1000, 1700], travel: [2, 18, 18], kd: true, name, ...extra });

// Second special (→↓↘ + soco): a rising blow that beats a jump-in (untouchable for its first
// frames) and knocks down. Named and tuned per fighter below.
const rising = (name, extra = {}) => ({ rank: 3, startup: 6, active: 6, recovery: 28, dmg: 110, hitstun: 0, blockstun: 16, push: 160,
  height: 'mid', chip: 10, box: [60, 800, 700, 2200], kd: true, fly: [140, 30], invuln: 6, name, ...extra });
// Third special (↓↙← + chute), when it is a sweep: low, knocks down (block it crouching).
const sweep = (name, extra = {}) => ({ rank: 3, startup: 11, active: 6, recovery: 24, dmg: 95, hitstun: 0, blockstun: 16, push: 200,
  height: 'low', chip: 10, box: [100, 0, 1000, 350], travel: [0, 11, 22], kd: true, lowBody: true, name, ...extra });

const tc2 = (extra = {}) => ({ rank: 2, startup: 12, active: 4, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 240,
  height: 'mid', box: [100, 700, 950, 1600], kd: true, ...extra });

export const CHARACTERS = {
  hotmonster: {
    name: 'Hotmonster',
    hp: 1000, walk: 38, back: 30, jumpVy: 200, jumpVx: 40, gravity: 11,
    model: 'assets/models/hotmonster.glb',
    combo: 'FÚRIA DO MONSTRO',
    targets: [{ from: 'lp', minChain: 1, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
    moves: {
      ...normals,
      // TERREMOTO (CHUTE+, CHUTE+, CHUTE+): a hammer fist from above (block it standing), then he pounces
      // on the opponent and smashes them into the ground (they bounce back up).
      q1: q1('MARTELADA', { startup: 12, height: 'high', box: [120, 900, 850, 1900] }),
      q2: q2('TERREMOTO', { dmg: 115, box: [100, 0, 950, 1400], travel: [4, 18, 30], bounce: true }),
      // Finisher of SOCO, SOCO, SOCO+: a lunging haymaker that smashes the opponent into the
      // ground; they bounce back up (bounce) and can be hit again.
      tc: { rank: 2, startup: 9, active: 4, recovery: 18, dmg: 110, hitstun: 0, blockstun: 16, push: 260, height: 'mid', box: [120, 1000, 900, 1550], travel: [0, 10, 30], kd: true, bounce: true },
      tc2: tc2({ dmg: 105 }), // spinning heel kick
      tc3: tc3('PATADA DO MONSTRO'), // rising uppercut
      // Special: throws a bag of dog food in an arc.
      special: { rank: 3, startup: 14, active: 0, recovery: 28, dmg: 100, hitstun: 22, blockstun: 16, push: 220, height: 'mid', chip: 10,
        projectile: { at: 14, dx: 350, y: 1350, vx: 75, vy: 70, g: 5, kind: 'racao' } },
      sp2: rising('MORDIDA DO MONSTRO', { dmg: 115 }),
      sp3: sweep('PATADA RASTEIRA'),
      // PATADA DO MONSTRO (↓↙← + soco): a heavy lunging hook with ARMADURA: one blow during the
      // wind-up does not stop it.
      sp4: { rank: 3, startup: 20, active: 4, recovery: 24, dmg: 120, hitstun: 0, blockstun: 18, push: 260, height: 'mid', chip: 12,
        box: [100, 950, 950, 1650], travel: [8, 20, 30], kd: true, armor: [2, 20], name: 'PATADA DO MONSTRO' },
      // Super: a rain of dog food bags falls on the opponent.
      super: { rank: 4, startup: 20, active: 0, recovery: 50, dmg: 85, hitstun: 24, blockstun: 14, push: 120, height: 'mid', chip: 10,
        invuln: 30, rain: { frames: [20, 30, 40, 50, 60], offsets: [-450, 0, 450, -220, 220], y: 4200, g: 7, kind: 'racao' } },
      // SUPER MÁXIMO "TEMPESTADE DE RAÇÃO": a storm of bags over the whole stage, most on the opponent.
      max: { rank: 4, startup: 20, active: 0, recovery: 70, dmg: 80, hitstun: 26, blockstun: 14, push: 100, height: 'mid', chip: 10,
        invuln: 30, rain: { frames: [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75],
          offsets: [0, -1500, 1500, -250, 250, -900, 900, 0, -2400, 2400, -150, 150], y: 4200, g: 7, kind: 'racao' } },
    },
  },
  flash: {
    name: 'Flash',
    hp: 950, walk: 48, back: 38, jumpVy: 210, jumpVx: 46, gravity: 11,
    model: 'assets/models/flash4.glb',
    // Alternative looks (render only), rigged by Mixamo's auto-rigger. Clássico: the previous main look.
    skins: [{ id: 'classico', name: 'Clássico', model: 'assets/models/flash.glb', size: 1 },
      { id: 'sport', name: 'Sport', model: 'assets/models/flash_sport.glb', size: 1, mixamo: true }],
    combo: 'UPPER RELÂMPAGO',
    targets: [{ from: 'hp', minChain: 0, btn: 'HP', to: 'tc' }, { from: 'lk', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
    moves: {
      ...normals,
      // PIRUETA ELÉTRICA (CHUTE+, CHUTE+, CHUTE+): a back kick, then a jumping spin kick that knocks down.
      q1: q1('COICE ELÉTRICO', { box: [150, 800, 950, 1400] }),
      q2: q2('PIRUETA ELÉTRICA', { box: [100, 900, 1000, 1800], travel: [2, 18, 20] }),
      // Finisher of SOCO+, SOCO+ (elbow, then this): uppercut that launches.
      tc: { rank: 2, startup: 7, active: 4, recovery: 20, dmg: 90, hitstun: 0, blockstun: 15, push: 120, height: 'mid', box: [80, 900, 650, 1850], launch: 175, jc: true },
      tc2: tc2({ startup: 10, active: 10, recovery: 16, travel: [0, 18, 26], box: [100, 600, 950, 1600] }), // hurricane kick (spins in the air)
      tc3: tc3('RAIO', { startup: 9 }), // rising elbow
      // Special: a fast shoulder dash.
      special: { rank: 3, startup: 8, active: 14, recovery: 16, dmg: 100, hitstun: 22, blockstun: 18, push: 250, height: 'mid', chip: 10,
        dash: 120, box: [60, 700, 620, 1550] },
      sp2: rising('RAIO SUBINDO', { startup: 5 }),
      // CHUTE RELÂMPAGO: a spinning kick that travels and hits three times; the last knocks down.
      sp3: { rank: 3, startup: 10, active: 21, recovery: 18, dmg: 35, hitstun: 26, blockstun: 12, push: 60, height: 'mid', chip: 10,
        box: [80, 700, 850, 1600], hits: [0, 8, 16], win: 5, travel: [0, 31, 30], pop: 110, finish: { dmg: 50, kd: true, push: 220 },
        name: 'CHUTE RELÂMPAGO' },
      // SUPERMAN (↓↙← + soco): leaps across half the stage and punches from above (block it standing).
      sp4: { rank: 3, startup: 14, active: 5, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 220, height: 'high', chip: 10,
        box: [100, 1000, 950, 1700], travel: [2, 19, 65], kd: true, name: 'SUPERMAN' },
      // Super: drinks a can of GARRA Energy. +50% damage and +20% speed for 8 seconds.
      super: { rank: 4, startup: 55, active: 0, recovery: 0, dmg: 0, invuln: 55, buff: 480 },
      // SUPER MÁXIMO "GARRA ENERGY MÁXIMO": three lightning dashes; the last knocks down far.
      max: { rank: 4, startup: 12, active: 62, recovery: 22, dmg: 120, hitstun: 34, blockstun: 18, push: 200, height: 'mid', chip: 15,
        hits: [0, 24, 48], win: 14, dash: 140, box: [60, 700, 620, 1550], invuln: 20, pop: 125, finish: { dmg: 150, kd: true, fly: [140, 75] } },
      // AGARRÃO "DERRUBADA": catches a leg and dumps the opponent on the floor.
      throw: grab(130, { kind: 'front', name: 'DERRUBADA', hold: 660, land: 50, after: 34 }),
    },
  },
};

CHARACTERS.genildo = {
  name: 'Genildo',
  // Military police officer: sturdier and a bit slower than the others.
  hp: 1050, walk: 34, back: 28, jumpVy: 195, jumpVx: 38, gravity: 11,
  model: 'assets/models/genildo_bope.glb',
  // Alternative looks (render only), rigged by Mixamo's auto-rigger. Clássico: the previous main look.
  skins: [{ id: 'classico', name: 'Clássico', model: 'assets/models/genildo.glb', size: 1 },
    { id: 'maloqueiro', name: 'Maloqueiro', model: 'assets/models/genildo_mal.glb', size: 1, mixamo: true }],
  combo: 'ENQUADRO',
  targets: [{ from: 'lk', minChain: 1, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // BACULEJO (CHUTE+, CHUTE+, CHUTE+): a knee in the clinch, then the pistol brought down from above.
    q1: q1('JOELHADA NO CLINCH', { startup: 8, dmg: 60, box: [80, 600, 700, 1300] }),
    q2: q2('CORONHADA', { startup: 14, box: [100, 1100, 900, 1700], travel: [0, 14, 16] }),
    // Finisher of CHUTE, CHUTE, SOCO+ (two knees, then this): uppercut that launches.
    tc: { rank: 2, startup: 8, active: 4, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 140, height: 'mid', box: [80, 900, 650, 1800], launch: 130, jc: true },
    tc2: tc2({ startup: 12, active: 4, recovery: 20, push: 300, box: [100, 700, 850, 1500] }), // muay thai knee
    tc3: tc3('ABORDAGEM'), // uppercut
    // Special: draws the pistol and fires one fast, straight shot.
    special: { rank: 3, startup: 16, active: 0, recovery: 24, dmg: 80, hitstun: 20, blockstun: 14, push: 180, height: 'mid', chip: 8,
      projectile: { at: 16, dx: 520, y: 1330, vx: 160, vy: 0, g: 0, kind: 'bullet' } },
    sp2: rising('ENQUADRO NO ALTO'),
    // TIRO BAIXO: crouches and shoots at the feet (block it crouching).
    sp3: { rank: 3, startup: 14, active: 0, recovery: 26, dmg: 75, hitstun: 20, blockstun: 14, push: 160, height: 'low', chip: 8, lowBody: true,
      projectile: { at: 14, dx: 520, y: 450, vx: 160, vy: 0, g: 0, kind: 'bullet' }, name: 'TIRO BAIXO' },
    // GIRO DA VIATURA (↓↙← + soco): a spinning hook kick to the head that launches for an air combo.
    sp4: { rank: 3, startup: 15, active: 4, recovery: 20, dmg: 95, hitstun: 0, blockstun: 16, push: 160, height: 'mid', chip: 10,
      box: [100, 1000, 950, 1800], travel: [0, 15, 16], launch: 150, name: 'GIRO DA VIATURA' },
    // Super "TOLERÂNCIA ZERO": a burst of five shots.
    super: { rank: 4, startup: 22, active: 0, recovery: 30, dmg: 55, hitstun: 22, blockstun: 12, push: 100, height: 'mid', chip: 8,
      invuln: 30, burst: { frames: [22, 29, 36, 43, 50], ys: [1330, 1250, 1380, 1290, 1340], dx: 520, vx: 170, kind: 'bullet' } },
    // SUPER MÁXIMO "OPERAÇÃO POLICIAL": six shots, then the handcuffs: whoever they catch is stuck
    // (cuff, long hitstun) and open to whatever Genildo does next.
    max: { rank: 4, startup: 22, active: 0, recovery: 50, dmg: 60, hitstun: 24, blockstun: 12, push: 80, height: 'mid', chip: 8,
      invuln: 30, burst: { frames: [22, 27, 32, 37, 42, 47, 58], ys: [1330, 1250, 1380, 1290, 1340, 1300, 1250], dx: 520, vx: 170,
        kind: 'bullet', kinds: ['bullet', 'bullet', 'bullet', 'bullet', 'bullet', 'bullet', 'algema'] },
      finish: { dmg: 80, hitstun: 100, push: 0, cuff: true } },
    // AGARRÃO "CLINCH": muay thai clinch, two knees and an uppercut that launches.
    throw: grab(70, { kind: 'launch', name: 'CLINCH', hold: 640, land: 84, after: 22, hits: [[19, 30], [37, 30]], launch: [95, 25] }),
  },
};

CHARACTERS.anderon = {
  name: 'Anderson Silva',
  // Capoeira and boxing.
  hp: 1000, walk: 40, back: 32, jumpVy: 200, jumpVx: 42, gravity: 11,
  model: 'assets/models/anderon.glb',
  combo: 'ARMADA DO ANDERSON',
  targets: [{ from: 'hp', minChain: 0, btn: 'HK', to: 'tc' }, { from: 'lp', minChain: 1, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // RODA DE CAPOEIRA (CHUTE+, CHUTE+, CHUTE+): meia-lua de frente, then the meia-lua de compasso.
    q1: q1('MEIA-LUA DE FRENTE', { startup: 11, active: 5, box: [120, 900, 950, 1600] }),
    q2: q2('MEIA-LUA DE COMPASSO', { dmg: 115 }),
    // Finisher of SOCO+, CHUTE+ (elbow, then a spinning "armada" kick that launches).
    tc: { rank: 2, startup: 10, active: 5, recovery: 20, dmg: 95, hitstun: 0, blockstun: 16, push: 160, height: 'mid', box: [100, 950, 900, 1750], launch: 160, jc: true },
    tc2: tc2({ startup: 12, dmg: 110 }), // muay thai roundhouse (fast enough to follow two jabs)
    tc3: tc3('SAIDEIRA'), // uppercut
    // Special "ARMADA": a capoeira spinning kick that travels forward and knocks down.
    special: { rank: 3, startup: 14, active: 5, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 220, height: 'mid', chip: 10,
      box: [100, 900, 900, 1700], travel: [0, 14, 40], kd: true },
    sp2: rising('JOELHADA VOADORA', { startup: 7, box: [60, 700, 750, 2100] }),
    // MARTELO: a capoeira kick coming down from above (block it standing).
    sp3: { rank: 3, startup: 16, active: 5, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 220, height: 'high', chip: 10,
      box: [100, 900, 950, 1700], travel: [0, 16, 24], kd: true, name: 'MARTELO' },
    // CHUTE TORNADO (↓↙← + soco): turns, jumps and spins a kick in the air (Rokoko mocap). Off the
    // floor for `hop` frames: sweeps and low projectiles pass under him.
    sp4: { rank: 3, startup: 16, active: 4, recovery: 22, dmg: 105, hitstun: 0, blockstun: 16, push: 220, height: 'mid', chip: 10,
      box: [100, 950, 950, 1850], travel: [0, 16, 30], kd: true, hop: [7, 27], name: 'CHUTE TORNADO' },
    // FURACÃO DO OCTÓGONO: advancing spinning heel kick.
    super: { rank: 4, startup: 18, active: 6, recovery: 30, dmg: 230, hitstun: 0, blockstun: 22, push: 260, height: 'mid', chip: 20,
      box: [100, 900, 950, 1750], travel: [0, 18, 46], stopAt: 450, kd: true, fly: [135, 70], invuln: 18 },
    // SUPER MÁXIMO "LIGAÇÃO DE VÍDEO": a quick video call that heals a lot (untouchable), then
    // hangs up and goes in with an ARMADA that throws far.
    max: { rank: 4, startup: 84, active: 6, recovery: 26, dmg: 230, hitstun: 0, blockstun: 22, push: 260, height: 'mid', chip: 20,
      box: [100, 900, 950, 1700], travel: [66, 90, 50], kd: true, fly: [150, 75], invuln: 66,
      heal: { from: 14, to: 62, every: 4, amount: 22 } },
    // AGARRÃO "BAIANA": MMA double-leg takedown, shoots in and slams the opponent down.
    throw: grab(130, { kind: 'front', name: 'BAIANA', hold: 660, land: 32, after: 46 }),
  },
};

CHARACTERS.hgl = {
  name: 'HGL',
  // Mechanic. Slides under attacks (and bullets) and throws his screwdriver.
  hp: 1000, walk: 40, back: 32, jumpVy: 200, jumpVx: 42, gravity: 11,
  model: 'assets/models/hgl.glb',
  combo: 'CABEÇADA ILEGAL',
  targets: [{ from: 'lk', minChain: 0, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // REVISÃO COMPLETA (CHUTE+, CHUTE+, CHUTE+): a jab with the screwdriver, then a lunging stab that
    // knocks down.
    q1: q1('APERTO', { startup: 9, box: [120, 1100, 900, 1500] }),
    q2: q2('REVISÃO COMPLETA', { startup: 15, box: [120, 1100, 1050, 1550], travel: [0, 15, 24] }),
    // Finisher of CHUTE, SOCO+: a big headbutt that launches.
    tc: { rank: 2, startup: 10, active: 4, recovery: 22, dmg: 95, hitstun: 0, blockstun: 16, push: 140, height: 'mid', box: [80, 1150, 650, 1750], launch: 150, jc: true, travel: [0, 10, 20] },
    tc2: tc2({ startup: 13, bounce: true, box: [100, 300, 900, 1700] }), // axe kick: smashes down, bounces
    tc3: tc3('PARAFUSADA'), // hook
    // Special "CARRINHO": a long low slide that knocks down. His body is low while sliding,
    // so high attacks and bullets pass over him. Block it crouching.
    special: { rank: 3, startup: 10, active: 16, recovery: 18, dmg: 95, hitstun: 0, blockstun: 16, push: 200, height: 'low', chip: 10,
      box: [80, 0, 820, 450], travel: [4, 26, 60], kd: true, lowBody: true },
    sp2: rising('MACACO HIDRÁULICO', { box: [60, 1000, 650, 2200] }),
    // PNEU: rolls a tyre along the floor (block it crouching, or jump it).
    sp3: { rank: 3, startup: 16, active: 0, recovery: 26, dmg: 90, hitstun: 0, blockstun: 14, push: 200, height: 'low', chip: 10, kd: true,
      projectile: { at: 16, dx: 450, y: 300, vx: 110, vy: 0, g: 0, kind: 'pneu' }, name: 'PNEU' },
    // GARANTIA (↓↙← + soco): a guard stance; a blow up close during it is cancelled and HGL answers
    // with an uppercut that launches (sp4c). Shots and supers are not caught; a whiff leaves him open.
    sp4: { rank: 3, startup: 26, active: 0, recovery: 16, dmg: 0, hitstun: 0, blockstun: 0, push: 0, height: 'mid',
      counter: [2, 26], into: 'sp4c', name: 'GARANTIA' },
    sp4c: { rank: 3, startup: 3, active: 4, recovery: 20, dmg: 110, hitstun: 0, blockstun: 16, push: 160, height: 'mid', chip: 10,
      box: [60, 800, 800, 2000], launch: 150, name: 'GARANTIA' },
    // Super "CHAVE DE FENDA": winds up like a baseball pitch and throws his screwdriver.
    super: { rank: 4, startup: 30, active: 0, recovery: 34, dmg: 230, hitstun: 0, blockstun: 20, push: 220, height: 'mid', chip: 20, kd: true,
      invuln: 30, projectile: { at: 30, dx: 450, y: 1400, vx: 150, vy: 0, g: 0, kind: 'screwdriver' } },
    // SUPER MÁXIMO "OFICINA COMPLETA": the screwdriver, a wrench and a hammer, one after the other.
    max: { rank: 4, startup: 30, active: 0, recovery: 44, dmg: 115, hitstun: 32, blockstun: 18, push: 160, height: 'mid', chip: 15,
      invuln: 30, burst: { frames: [30, 40, 50], ys: [1300, 1000, 1250], dx: 450, vx: 155, kind: 'screwdriver', kinds: ['screwdriver', 'chave', 'martelo'] },
      pop: 125, finish: { dmg: 170, kd: true, fly: [140, 70] } },
    // AGARRÃO "CABEÇADA": grabs the collar and headbutts the opponent away.
    throw: grab(120, { kind: 'launch', name: 'CABEÇADA', hold: 620, land: 26, after: 28, launch: [70, 40] }),
  },
};

CHARACTERS.davidson = {
  name: 'Davidson',
  // Capoeira. His super is smoking a huge joint, which heals him (if nobody hits him first).
  hp: 1000, walk: 40, back: 32, jumpVy: 205, jumpVx: 44, gravity: 11,
  model: 'assets/models/davidson.glb',
  combo: 'GINGA DO DAVIDSON',
  targets: [{ from: 'lk', minChain: 0, btn: 'HK', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // MALANDRAGEM (CHUTE+, CHUTE+, CHUTE+): queixada, then the armada that knocks down.
    q1: q1('QUEIXADA', { startup: 11, box: [120, 900, 950, 1600] }),
    q2: q2('MALANDRAGEM', { dmg: 115, startup: 20, box: [100, 900, 1050, 1700], travel: [2, 20, 16] }),
    // Finisher of CHUTE, CHUTE+ (ponteira, then a spinning "chapa" that launches).
    tc: { rank: 2, startup: 11, active: 5, recovery: 20, dmg: 95, hitstun: 0, blockstun: 16, push: 150, height: 'mid', box: [100, 900, 900, 1700], launch: 155, jc: true },
    tc2: tc2({ startup: 16, dmg: 110, travel: [0, 14, 30] }), // jumping spinning kick
    tc3: tc3('BOLADÃO'), // rising uppercut
    // Special "CHAPA GIRATÓRIA": a spinning capoeira kick that travels and knocks down.
    special: { rank: 3, startup: 15, active: 5, recovery: 22, dmg: 105, hitstun: 0, blockstun: 16, push: 230, height: 'mid', chip: 10,
      box: [100, 800, 950, 1700], travel: [0, 15, 42], kd: true },
    sp2: rising('MEIA-LUA', { startup: 8, box: [80, 800, 900, 2100] }),
    sp3: sweep('RASTEIRA'),
    // PARAFUSO (↓↙← + soco): the capoeira butterfly twist, flat in the air, passing over and through
    // the opponent (hits on the way; blocked, he lands behind them). Sweeps pass under the jump.
    sp4: { rank: 3, startup: 14, active: 8, recovery: 20, dmg: 95, hitstun: 0, blockstun: 16, push: 0, height: 'mid', chip: 10,
      box: [0, 700, 800, 1700], travel: [4, 26, 55], through: true, hop: [7, 26], kd: true, name: 'PARAFUSO' },
    // Super "BASEADO GIGANTE": lights up a huge joint and heals while smoking it.
    // Untouchable at first; a hit later puts it out.
    super: { rank: 4, startup: 30, active: 0, recovery: 96, dmg: 0, hitstun: 0, blockstun: 0, push: 0, height: 'mid',
      invuln: 50, heal: { from: 30, to: 120, every: 6, amount: 20 } },
    // SUPER MÁXIMO "NUVEM DE FUMAÇA": vanishes in a cloud of smoke (untouchable), comes out behind
    // the opponent and finishes with a CHAPA that throws far (block it the other way!).
    max: { rank: 4, startup: 46, active: 6, recovery: 26, dmg: 350, hitstun: 0, blockstun: 22, push: 260, height: 'mid', chip: 20,
      box: [100, 800, 950, 1700], kd: true, fly: [150, 75], invuln: 40, vanish: [6, 36], behind: 700 },
    // AGARRÃO "VINGATIVA": capoeira hip throw, the opponent goes down in front of him.
    throw: grab(130, { kind: 'front', name: 'VINGATIVA', hold: 620, land: 60, after: 30 }),
  },
};

// First BOSS. Heavier and slower than everyone, with more health. Brawls with big haymakers.
CHARACTERS.trump = {
  name: 'Trump',
  boss: true, stage: 'whitehouse', // the boss's own stage (drawn by "random" when he fights)
  hp: 1250, walk: 32, back: 26, jumpVy: 190, jumpVx: 36, gravity: 12,
  model: 'assets/models/trump.glb',
  combo: 'ACORDO FECHADO',
  targets: [{ from: 'lp', minChain: 1, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // NEGOCIAÇÃO (CHUTE+, CHUTE+, CHUTE+): a stiff-armed shove, then a backhand that sends them flying.
    q1: q1('OMBRADA', { startup: 11, push: 160, box: [100, 900, 900, 1500], travel: [0, 11, 20] }),
    q2: q2('NEGOCIAÇÃO', { startup: 15, push: 300, box: [100, 1000, 950, 1600], travel: [0, 15, 14] }),
    // Heavier strong punch: slower, hits harder.
    hp: { ...normals.hp, startup: 10, recovery: 20, dmg: 95, push: 230 },
    // Finisher of SOCO, SOCO, SOCO+ ("ACORDO FECHADO"): a lunging haymaker that knocks down.
    tc: { rank: 2, startup: 10, active: 4, recovery: 20, dmg: 115, hitstun: 0, blockstun: 16, push: 260, height: 'mid',
      box: [120, 1000, 900, 1550], travel: [0, 10, 26], kd: true },
    tc2: tc2({ startup: 12, dmg: 110 }), // roundhouse
    tc3: tc3('TARIFA EXTRA', { dmg: 100, startup: 11 }), // hook to the head
    // Special "TARIFAÇO": a slow, long lunging straight that knocks down.
    special: { rank: 3, startup: 16, active: 5, recovery: 24, dmg: 110, hitstun: 0, blockstun: 18, push: 260, height: 'mid', chip: 10,
      box: [120, 1050, 950, 1550], travel: [0, 16, 44], kd: true },
    // Super "VOCÊ ESTÁ DEMITIDO!": points at the opponent and blasts them away from mid range
    // (fly: they are thrown far, high and long). Untouchable while pointing; laughs afterwards.
    super: { rank: 4, startup: 26, active: 4, recovery: 60, dmg: 240, hitstun: 0, blockstun: 22, push: 300, height: 'mid', chip: 20,
      box: [150, 700, 2600, 1700], kd: true, fly: [150, 70], invuln: 30, blast: true },
    sp2: rising('VETO', { startup: 8, dmg: 120 }),
    // TACADA DE GOLFE: a golf ball hit in an arc.
    sp3: { rank: 3, startup: 14, active: 0, recovery: 26, dmg: 85, hitstun: 22, blockstun: 14, push: 180, height: 'mid', chip: 8,
      projectile: { at: 14, dx: 450, y: 700, vx: 105, vy: 55, g: 3, kind: 'golfe' }, name: 'TACADA DE GOLFE' },
    // DECRETO (↓↙← + soco): a spinning backfist that breaks the guard: blocked, the arms are knocked open
    // for a long time and Trump moves first.
    sp4: { rank: 3, startup: 16, active: 4, recovery: 18, dmg: 90, hitstun: 0, blockstun: 34, push: 120, height: 'mid', chip: 15,
      box: [80, 1000, 900, 1650], travel: [0, 16, 20], kd: true, guardBreak: true, name: 'DECRETO' },
    // SUPER MÁXIMO "MURO NA FRONTEIRA": a wall drops from the sky on the opponent, wherever they
    // are. Walking away in time gets out from under it.
    max: { rank: 4, startup: 26, active: 0, recovery: 60, dmg: 350, hitstun: 0, blockstun: 26, push: 200, height: 'mid', chip: 20, kd: true,
      invuln: 30, rain: { frames: [26], offsets: [0], y: 5200, g: 6, kind: 'muro' } },
  },
};

// Hallsmonster: a brawler who throws a giant chocolate bonbon as his super.
CHARACTERS.hallsmonster = {
  name: 'Hallsmonster',
  hp: 1050, walk: 38, back: 30, jumpVy: 200, jumpVx: 40, gravity: 11,
  model: 'assets/models/hallsmonster.glb',
  mixamo: true, // rigged by Mixamo's auto-rigger
  combo: 'DOCE PANCADA',
  targets: [{ from: 'lp', minChain: 1, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // PIRULITADA (CHUTE+, CHUTE+, CHUTE+): two blows with a giant lollipop; the second, from above,
    // knocks down.
    q1: q1('PIRULITADA', { startup: 9, box: [120, 900, 1000, 1600] }),
    q2: q2('PIRULITÃO', { startup: 20, box: [100, 700, 1050, 1900], travel: [2, 20, 16] }),
    // Finisher of SOCO, SOCO, SOCO+ ("DOCE PANCADA"): a big hook that knocks down.
    tc: { rank: 2, startup: 9, active: 4, recovery: 20, dmg: 105, hitstun: 0, blockstun: 16, push: 250, height: 'mid',
      box: [120, 1000, 900, 1550], travel: [0, 9, 26], kd: true },
    tc2: tc2({ dmg: 105 }),
    tc3: tc3('HEADSHOT'), // cross
    // Special "TRUFADA": a heavy punch from above with a step in, knocks down.
    special: { rank: 3, startup: 14, active: 5, recovery: 22, dmg: 105, hitstun: 0, blockstun: 16, push: 240, height: 'mid', chip: 10,
      box: [120, 1000, 950, 1600], travel: [0, 14, 24], kd: true },
    sp2: rising('PIRULITO'),
    // BALA DE GOMA: a chewy candy thrown low along the floor (block it crouching).
    sp3: { rank: 3, startup: 14, active: 0, recovery: 26, dmg: 80, hitstun: 22, blockstun: 14, push: 180, height: 'low', chip: 8,
      projectile: { at: 14, dx: 450, y: 350, vx: 120, vy: 0, g: 0, kind: 'goma' }, name: 'BALA DE GOMA' },
    // FURACÃO MENTOLADO (↓↙← + soco): a 720 tornado kick that hits three times, the last knocks down.
    sp4: { rank: 3, startup: 12, active: 19, recovery: 22, dmg: 40, hitstun: 26, blockstun: 12, push: 60, height: 'mid', chip: 10,
      box: [80, 800, 850, 1700], hits: [0, 7, 14], win: 5, travel: [0, 31, 25], pop: 110, finish: { dmg: 55, kd: true, push: 220 },
      hop: [4, 30], name: 'FURACÃO MENTOLADO' },
    // Super "CHOCOLATE DA CACAU SHOW!": winds up like a pitcher and throws a giant wrapped bonbon
    // that spins across the stage and knocks down.
    super: { rank: 4, startup: 30, active: 0, recovery: 34, dmg: 220, hitstun: 0, blockstun: 20, push: 220, height: 'mid', chip: 20, kd: true,
      invuln: 30, projectile: { at: 30, dx: 450, y: 1400, vx: 140, vy: 0, g: 0, kind: 'chocolate' } },
    // SUPER MÁXIMO "CAIXA DE BOMBONS": three giant bonbons in a row (low enough to hit a crouch);
    // the last one knocks down.
    max: { rank: 4, startup: 30, active: 0, recovery: 50, dmg: 120, hitstun: 32, blockstun: 18, push: 160, height: 'mid', chip: 15,
      invuln: 30, burst: { frames: [30, 40, 50], ys: [1000, 1000, 1000], dx: 450, vx: 150, kind: 'chocolate' },
      pop: 125, finish: { dmg: 170, kd: true, fly: [140, 70] } },
  },
};

// Gustavo: a footballer who fights with his feet. His super BICUDA! kicks a ball at the opponent.
CHARACTERS.gustavo = {
  name: 'Gustavo',
  hp: 1000, walk: 42, back: 34, jumpVy: 205, jumpVx: 44, gravity: 11,
  model: 'assets/models/gustavo.glb',
  combo: 'GOLAÇO',
  targets: [{ from: 'lk', minChain: 1, btn: 'HK', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // TIRO DE META (CHUTE+, CHUTE+, CHUTE+): a chapa, then a goalkeeper's volley that knocks down.
    q1: q1('CHAPA', { startup: 9, box: [120, 800, 950, 1500] }),
    q2: q2('TIRO DE META', { startup: 16, box: [120, 700, 1050, 1600], travel: [2, 16, 20] }),
    // GOLAÇO (CHUTE, CHUTE, CHUTE+): a high roundhouse that launches.
    tc: { rank: 2, startup: 10, active: 4, recovery: 20, dmg: 95, hitstun: 0, blockstun: 16, push: 160, height: 'mid', box: [100, 900, 900, 1750], launch: 155, jc: true },
    tc2: tc2({ startup: 11, dmg: 105 }), // CHUTÃO: a strong front kick
    tc3: tc3('CABEÇADA', { startup: 12, dmg: 100, box: [100, 1300, 750, 1750] }), // header
    // Special "PEDALADA": a spinning kick that steps in and knocks down.
    special: { rank: 3, startup: 14, active: 5, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 220, height: 'mid', chip: 10,
      box: [100, 900, 900, 1700], travel: [0, 14, 30], kd: true },
    sp2: rising('BICICLETA', { startup: 8, box: [0, 1000, 800, 2300] }),
    // CANETA: slides low between the opponent's legs and comes out behind them (through: the
    // bodies don't push each other and the slide keeps going after it hits).
    sp3: { rank: 3, startup: 8, active: 18, recovery: 20, dmg: 90, hitstun: 0, blockstun: 16, push: 120, height: 'low', chip: 10,
      box: [-200, 0, 600, 400], travel: [4, 30, 75], through: true, kd: true, lowBody: true, name: 'CANETA' },
    // VOLEIO (↓↙← + soco): a jumping front kick, an anti-air: 50% more damage on someone in the air.
    // Off the floor while jumping (sweeps pass under).
    sp4: { rank: 3, startup: 14, active: 5, recovery: 20, dmg: 90, hitstun: 0, blockstun: 16, push: 200, height: 'mid', chip: 10,
      box: [80, 900, 900, 2100], travel: [2, 14, 18], kd: true, airBonus: 150, hop: [5, 22], name: 'VOLEIO' },
    // Super "BICUDA!": kicks a ball hard and low at the opponent; it knocks down.
    super: { rank: 4, startup: 26, active: 0, recovery: 30, dmg: 220, hitstun: 0, blockstun: 20, push: 220, height: 'mid', chip: 20, kd: true,
      invuln: 30, projectile: { at: 26, dx: 520, y: 650, vx: 175, vy: 0, g: 0, kind: 'bola' } },
    // SUPER MÁXIMO "CHUTE A GOL": two low balls, then a bicycle kick whose ball throws far.
    max: { rank: 4, startup: 22, active: 0, recovery: 46, dmg: 110, hitstun: 32, blockstun: 18, push: 160, height: 'mid', chip: 15,
      invuln: 30, burst: { frames: [22, 32, 52], ys: [650, 650, 1100], dx: 520, vx: 180, kind: 'bola' },
      pop: 125, finish: { dmg: 160, kd: true, fly: [155, 80] } },
  },
};

// Second BOSS. Heavy like Trump, with a short-range area super.
CHARACTERS.lula = {
  name: 'Lula',
  boss: true, stage: 'marcozero',
  mixamo: true, // rigged by Mixamo's auto-rigger (model scaled to the others' height)
  // Alternative looks (render only): same moves, another model. mixamo: rigged by Mixamo's
  // auto-rigger (its skin weights need no waist repair).
  skins: [{ id: 'presidente', name: 'Presidente', model: 'assets/models/lula_presidente.glb', size: 1, mixamo: true }],
  hp: 1250, walk: 33, back: 27, jumpVy: 190, jumpVx: 36, gravity: 12,
  model: 'assets/models/lula.glb',
  combo: 'COMPANHEIRADA',
  targets: [{ from: 'lp', minChain: 1, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // PALANQUE (CHUTE+, CHUTE+, CHUTE+): a punch to the body, then an uppercut with the fist up high
    // that knocks down.
    q1: q1('COMÍCIO', { startup: 10, box: [120, 800, 950, 1300], travel: [0, 10, 18] }),
    q2: q2('PALANQUE', { startup: 12, dmg: 115, box: [80, 900, 750, 2000], travel: [0, 12, 14], fly: [150, 30] }),
    hp: { ...normals.hp, startup: 10, recovery: 20, dmg: 95, push: 230 },
    // Finisher of SOCO, SOCO, SOCO+ ("COMPANHEIRADA"): a lunging hook that knocks down.
    tc: { rank: 2, startup: 10, active: 4, recovery: 20, dmg: 115, hitstun: 0, blockstun: 16, push: 260, height: 'mid',
      box: [120, 1000, 900, 1550], travel: [0, 10, 26], kd: true },
    tc2: tc2({ startup: 12, dmg: 110 }),
    tc3: tc3('SOCO DO POVÃO', { dmg: 100, startup: 11 }), // hook
    // Special "PICANHA": a heavy straight punch with one step in (no running) that knocks down.
    special: { rank: 3, startup: 14, active: 5, recovery: 22, dmg: 110, hitstun: 0, blockstun: 18, push: 260, height: 'mid', chip: 10,
      box: [120, 1000, 950, 1550], travel: [0, 14, 22], kd: true },
    sp2: rising('PICANHA NO ALTO', { startup: 8, dmg: 120 }),
    // DISCURSO: a short wave of sound out of the mouth that pushes the opponent far away.
    sp3: { rank: 3, startup: 18, active: 6, recovery: 24, dmg: 90, hitstun: 0, blockstun: 18, push: 420, height: 'mid', chip: 10,
      box: [100, 300, 1500, 1800], kd: true, fly: [90, 75], shout: true, name: 'DISCURSO' },
    // FAZ O PIX (↓↙← + soco): a hook to the body that takes half a level of the opponent's super meter.
    sp4: { rank: 3, startup: 12, active: 4, recovery: 20, dmg: 80, hitstun: 22, blockstun: 14, push: 160, height: 'mid', chip: 8,
      box: [100, 600, 850, 1300], travel: [2, 12, 30], steal: 500, name: 'FAZ O PIX' },
    // Super "FAZ O L!": raises the hand making the L and a green-and-yellow wave bursts out all
    // around him (behind him too), throwing whoever is close far away. Untouchable while he raises it.
    super: { rank: 4, startup: 28, active: 6, recovery: 46, dmg: 230, hitstun: 0, blockstun: 22, push: 300, height: 'mid', chip: 20,
      box: [-1300, 0, 1500, 2000], kd: true, fly: [145, 65], invuln: 34, wave: true },
    // SUPER MÁXIMO "FAZ O L GIGANTE": the wave sweeps the whole stage along the floor (jumping
    // over it is the way out).
    max: { rank: 4, startup: 32, active: 8, recovery: 50, dmg: 350, hitstun: 0, blockstun: 26, push: 300, height: 'mid', chip: 20,
      box: [-9000, 0, 9000, 600], kd: true, fly: [150, 70], invuln: 38, wave: 'big' },
  },
};

// Arthur: a kid footballer with the Seleção's number 9. Small, quick and light on his feet; his
// super is a huge VOADORA (flying kick) that crosses the stage.
CHARACTERS.arthur = {
  name: 'Arthur',
  size: 0.86, // a kid: drawn smaller (visual only)
  mixamo: true, // rigged by Mixamo's auto-rigger
  hp: 950, walk: 46, back: 37, jumpVy: 212, jumpVx: 48, gravity: 11,
  model: 'assets/models/arthur.glb',
  combo: 'TABELINHA',
  targets: [{ from: 'lp', minChain: 1, btn: 'HK', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // TABELA (CHUTE+, CHUTE+, CHUTE+): a side-foot kick, then a spinning first-time shot that knocks down.
    q1: q1('TABELA', { startup: 9, box: [150, 700, 950, 1300] }),
    q2: q2('CHUTE DE PRIMEIRA', { startup: 15, box: [100, 900, 1050, 1700], travel: [2, 15, 18] }),
    // TABELINHA (SOCO, SOCO, CHUTE+): a high roundhouse that launches.
    tc: { rank: 2, startup: 10, active: 4, recovery: 20, dmg: 90, hitstun: 0, blockstun: 16, push: 160, height: 'mid', box: [100, 900, 900, 1750], launch: 155, jc: true },
    tc2: tc2({ startup: 11, dmg: 100, name: 'LANÇAMENTO' }), // a high front kick
    tc3: tc3('CHAPÉU', { startup: 9, dmg: 90 }), // rising kick out of the crouch
    // Special "ELÁSTICO": a jumping spin kick that steps in and knocks down.
    special: { rank: 3, startup: 15, active: 5, recovery: 22, dmg: 95, hitstun: 0, blockstun: 16, push: 220, height: 'mid', chip: 10,
      box: [100, 900, 950, 1700], travel: [0, 16, 32], kd: true },
    sp2: rising('CABECEIO', { startup: 7, box: [40, 1100, 650, 2200] }),
    sp3: sweep('CHUTE RASTEIRO', { startup: 10 }),
    // LATERAL (↓↙← + soco): a throw-in, the ball thrown from behind the head in an arc. It
    // flies over a fighter right in front and comes down at mid to long range (or on a jump).
    sp4: { rank: 3, startup: 22, active: 0, recovery: 30, dmg: 70, hitstun: 20, blockstun: 14, push: 180, height: 'mid', chip: 8,
      projectile: { at: 22, dx: 250, y: 1950, vx: 85, vy: 40, g: 4, kind: 'bola' }, name: 'LATERAL' },
    // Super "VOADORA!": runs and flies feet first across the stage (about 2.3 m), throwing the
    // opponent far. Untouchable on the way up.
    super: { rank: 4, startup: 16, active: 12, recovery: 28, dmg: 230, hitstun: 0, blockstun: 22, push: 260, height: 'mid', chip: 20,
      box: [100, 800, 1050, 1750], travel: [2, 28, 88], stopAt: 450, kd: true, fly: [135, 70], invuln: 22 },
    // SUPER MÁXIMO "HAT-TRICK": three voadoras in a row; the last throws far.
    max: { rank: 4, startup: 16, active: 64, recovery: 28, dmg: 110, hitstun: 36, blockstun: 20, push: 200, height: 'mid', chip: 15,
      box: [100, 800, 1050, 1750], hits: [0, 26, 52], win: 12, travel: [2, 76, 80], stopAt: 450, invuln: 22,
      pop: 125, finish: { dmg: 170, kd: true, fly: [150, 85] } },
  },
};

// KaZaA: the game's creator. His super BUG NO SISTEMA! glitches the opponent from afar and steals
// their life: KaZaA heals as much as the hit takes away.
CHARACTERS.kazaa = {
  name: 'KaZaA',
  mixamo: true, // rigged by Mixamo's auto-rigger
  hp: 1000, walk: 40, back: 32, jumpVy: 205, jumpVx: 44, gravity: 11,
  model: 'assets/models/kazaa.glb',
  combo: 'CTRL+ALT+DEL',
  targets: [{ from: 'lp', minChain: 1, btn: 'HP', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3, ...Q4],
  moves: {
    ...normals,
    // DOWNLOAD (CHUTE+, CHUTE+, CHUTE+): both palms push a glitch into the opponent, then an arm brought
    // down from above crashes them (TRAVAMENTO, knocks down).
    q1: q1('DOWNLOAD', { startup: 11, box: [120, 900, 1000, 1600], glitch: true }),
    q2: q2('TRAVAMENTO', { startup: 17, box: [100, 800, 1050, 1800], travel: [0, 17, 14], glitch: true }),
    // Finisher of SOCO, SOCO, SOCO+ ("CTRL+ALT+DEL"): a big hook that knocks down.
    tc: { rank: 2, startup: 9, active: 4, recovery: 20, dmg: 105, hitstun: 0, blockstun: 16, push: 250, height: 'mid',
      box: [120, 1000, 900, 1550], travel: [0, 9, 26], kd: true },
    tc2: tc2({ dmg: 105, name: 'REINICIAR' }),
    tc3: tc3('DEBUG'), // uppercut
    // Special "TELA AZUL": a long lunging straight that knocks down.
    special: { rank: 3, startup: 14, active: 5, recovery: 22, dmg: 100, hitstun: 0, blockstun: 16, push: 240, height: 'mid', chip: 10,
      box: [120, 1000, 1000, 1550], travel: [0, 14, 30], kd: true },
    sp2: rising('OVERCLOCK'),
    // POP-UP: an error window that floats slowly across to the opponent.
    sp3: { rank: 3, startup: 16, active: 0, recovery: 24, dmg: 85, hitstun: 24, blockstun: 14, push: 160, height: 'mid', chip: 8,
      projectile: { at: 16, dx: 450, y: 1300, vx: 45, vy: 0, g: 0, kind: 'popup' }, name: 'POP-UP' },
    // P2P (↓↙← + soco): glitches out, comes back behind the opponent and hits with a backfist.
    // Untouchable while gone.
    sp4: { rank: 3, startup: 20, active: 4, recovery: 22, dmg: 90, hitstun: 0, blockstun: 16, push: 180, height: 'mid', chip: 10,
      box: [80, 900, 850, 1600], teleport: 12, invuln: 15, kd: true, name: 'P2P' },
    // Super "BUG NO SISTEMA!": raises both hands and the opponent glitches (reaches mid range);
    // drain: KaZaA heals that percentage of the damage done.
    super: { rank: 4, startup: 24, active: 6, recovery: 36, dmg: 200, hitstun: 0, blockstun: 20, push: 160, height: 'mid', chip: 15,
      box: [150, 0, 2600, 2000], kd: true, invuln: 26, drain: 100, glitch: true },
    // SUPER MÁXIMO "TELA AZUL DA MORTE": the screen crashes and the opponent glitches five times
    // in a row; every blow steals life.
    max: { rank: 4, startup: 24, active: 52, recovery: 30, dmg: 70, hitstun: 30, blockstun: 16, push: 40, height: 'mid', chip: 15,
      box: [150, 0, 2600, 2000], hits: [0, 12, 24, 36, 48], win: 4, invuln: 30, drain: 100, glitch: true, bsod: true,
      pop: 125, finish: { dmg: 140, kd: true, fly: [140, 70] } },
  },
};

// Jorge: a hardcore rock musician who fights with acrobatic capoeira (aú, queixada, bênção, meia-lua
// de compasso). His guitar is a weapon: POWER CHORD throws a wave of sound, and the SHOW DE ROCK
// brings a wall of amplifiers.
CHARACTERS.jorge = {
  name: 'Jorge',
  mixamo: true, // rigged by Mixamo's auto-rigger
  hp: 1000, walk: 44, back: 35, jumpVy: 212, jumpVx: 46, gravity: 11,
  model: 'assets/models/jorge.glb',
  combo: 'RODA PUNK',
  targets: [{ from: 'lk', minChain: 0, btn: 'HK', to: 'tc' }, { from: 'hp', minChain: 0, btn: 'HK', to: 'tc2' }, T3,
    { from: 'hp', minChain: 0, btn: 'HP', to: 'gt1' }, { from: 'gt1', minChain: 0, btn: 'HP', to: 'gt2' }],
  moves: {
    ...normals,
    // BÊNÇÃO: a push kick to the chest.
    lk: { ...normals.lk, startup: 8, push: 170, box: [150, 600, 850, 1150] },
    // QUEIXADA: a wide outside kick to the head.
    hk: { ...normals.hk, startup: 12, box: [150, 950, 950, 1550] },
    // Finisher of CHUTE, CHUTE+ ("RODA PUNK"): MEIA-LUA DE COMPASSO, a hand on the floor and the
    // heel swung round, which launches.
    tc: { rank: 2, startup: 12, active: 5, recovery: 20, dmg: 95, hitstun: 0, blockstun: 16, push: 150, height: 'mid',
      box: [100, 700, 950, 1700], launch: 155, jc: true },
    tc2: tc2({ startup: 14, dmg: 105, box: [80, 600, 950, 1500], name: 'CHAPÉU DE COURO' }), // spinning kick
    tc3: tc3('RABO DE ARRAIA'), // rising crescent kick out of the crouch
    // GUITARRADA (SOCO+, SOCO+, SOCO+): after the punch he swings the guitar like an axe (long
    // reach), then SOLO FINAL: jumps and smashes it down on the opponent (hits high, knocks down).
    gt1: { rank: 2, startup: 9, active: 4, recovery: 18, dmg: 70, hitstun: 24, blockstun: 14, push: 110, height: 'mid',
      box: [150, 700, 1200, 1700], travel: [0, 9, 14], name: 'GUITARRADA' },
    gt2: { rank: 2, startup: 22, active: 5, recovery: 24, dmg: 115, hitstun: 0, blockstun: 18, push: 220, height: 'high',
      box: [150, 0, 1250, 2000], travel: [4, 22, 16], kd: true, name: 'SOLO FINAL' },
    // Special "POWER CHORD": strikes the guitar and a wave of sound flies across the stage.
    special: { rank: 3, startup: 16, active: 0, recovery: 24, dmg: 85, hitstun: 22, blockstun: 14, push: 180, height: 'mid', chip: 10,
      riff: true, projectile: { at: 16, dx: 450, y: 1150, vx: 115, vy: 0, g: 0, kind: 'acorde' } },
    sp2: rising('AÚ BATIDO', { startup: 7, box: [40, 900, 700, 2200], fly: [130, 40] }), // kick into a back flip
    // STAGE DIVE: a front flip that lands on the opponent. Hits high: block it standing.
    sp3: { rank: 3, startup: 22, active: 6, recovery: 22, dmg: 105, hitstun: 0, blockstun: 16, push: 200, height: 'high', chip: 10,
      box: [100, 500, 1000, 1800], travel: [2, 26, 40], kd: true, name: 'STAGE DIVE' },
    // MARTELO PUNK (↓↙← + soco): a jumping axe kick from above (block it standing) that bounces the
    // opponent off the floor, so the combo goes on. Off the floor while jumping.
    sp4: { rank: 3, startup: 18, active: 5, recovery: 22, dmg: 100, hitstun: 0, blockstun: 18, push: 160, height: 'high', chip: 10,
      box: [80, 600, 900, 2000], travel: [2, 18, 22], kd: true, bounce: true, hop: [6, 26], name: 'MARTELO PUNK' },
    // Super "MOSH PIT": three capoeira kicks in a row (meia-lua de frente, chapa,
    // parafuso) with a trail of fire, moving in; the last throws far.
    super: { rank: 4, startup: 12, active: 50, recovery: 30, dmg: 75, hitstun: 36, blockstun: 18, push: 120, height: 'mid', chip: 15,
      box: [100, 600, 1000, 1700], hits: [0, 20, 40], win: 10, travel: [0, 60, 18], invuln: 18,
      pop: 125, finish: { dmg: 120, kd: true, fly: [150, 80] } },
    // SUPER MÁXIMO "SHOW DE ROCK": a wall of amplifiers rises behind him and four chords blast a
    // giant wave of sound across the stage, high enough to catch a jump; then he smashes the
    // guitar on the floor.
    max: { rank: 4, startup: 34, active: 44, recovery: 40, dmg: 80, hitstun: 30, blockstun: 16, push: 60, height: 'mid', chip: 15,
      box: [100, 0, 4200, 2600], hits: [0, 14, 28, 40], win: 4, invuln: 36, riff: 'big', amp: true,
      pop: 125, finish: { dmg: 170, kd: true, fly: [150, 80] } },
    // AGARRÃO "TESOURA": catches the opponent between his legs and takes them down in front.
    throw: grab(125, { kind: 'front', name: 'TESOURA', hold: 640, land: 50, after: 32 }),
  },
};

porContato(CHARACTERS); // the hit boxes end where the fist or foot touches (contato.js)
porImpacto(CHARACTERS); // each blow's own freeze, direction and strength (impacto.js)

// The look a fighter is drawn with: its own, or one of its skins (unknown ids fall back to its own).
export function lookOf(char, skin) {
  const c = CHARACTERS[char];
  const s = skin && c.skins?.find((x) => x.id === skin);
  return s ? { model: s.model, size: s.size ?? c.size ?? 1, mixamo: !!s.mixamo, skin: s.id }
    : { model: c.model, size: c.size || 1, mixamo: !!c.mixamo, skin: null };
}

export const BUFF_DMG = 150;   // percent
export const BUFF_SPEED = 120; // percent

export function moveTotal(m) {
  return m.startup + m.active + m.recovery;
}
