// Turns a fighter's simulation state into a pose for Character.applyPose().
// Clips: idle stance and the jab come from box_01, the strong punch from box_02.
// Everything else is procedural (IK targets in model units, see character.js).
import { CHARACTERS } from '../sim/moves.js';
import { ROLL_FRAMES } from '../sim/fighter.js';

const lerp = (a, b, k) => a + (b - a) * k;
const lerpArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const ease = (k) => k * k * (3 - 2 * k);

const KEYS = ['hip', 'hipRot', 'spine', 'head', 'lh', 'rh', 'lf', 'rf', 'body', 'toe'];

export function basePose() {
  return {
    clip: null, clipTime: 0, armsIK: false, legsIK: false,
    hip: [0, -0.06, -0.01], hipRot: [0, 0, 0], spine: [0.08, -0.15, 0], head: [0, 0.15, 0],
    lh: [-0.07, 0.07, 0.15], rh: [0.07, 0.05, 0.12],
    lf: [0.03, 0, 0.13], rf: [-0.03, 0, -0.11],
    body: [0, 0, 0, 0, 0], toe: [0, 0],
    alpha: 0.45, hand: null,
  };
}

export function mixPose(a, b, k) {
  const out = { ...a };
  for (const key of KEYS) out[key] = lerpArr(a[key], b[key], k);
  return out;
}

function withP(base, patch) {
  const p = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (KEYS.includes(k)) p[k] = base[k].map((x, i) => x + (v[i] || 0));
    else p[k] = v;
  }
  return p;
}

const STANCE = basePose();
// Base for clip-driven poses: no extra hip/spine/head offsets on top of the clip.
const CLIP = { ...STANCE, hip: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0] };
// Locomotion: upper body from the boxing stance clip (same guard as idle, so moving and
// standing blend seamlessly), feet planted where the clip has them and moved by IK.
const LOCO = { ...CLIP, clip: 'box_01', legsIK: true, lf: [0, 0, 0], rf: [0, 0, 0], toe: [0, 0] };
const CROUCH = withP(STANCE, { hip: [0, -0.17, -0.03], spine: [0.22, 0, 0], lh: [0, -0.12, 0.02], rh: [0, -0.12, 0.02], lf: [0.02, 0, 0.03], rf: [-0.02, 0, -0.04] });
// Crouch from Mixamo "Crouch Idle" (low squat), with the guard held up by arm IK anchored at
// the clip's shoulders and the head up, looking at the opponent.
const KNEEL = { ...CLIP, clip: 'Crouch_Idle', clipTime: 0.5, armsIK: true, armsFromShoulder: true, fists: true,
  spine: [-0.14, 0, 0], head: [-0.3, 0, 0], lh: [-0.03, 0.03, 0.13], rh: [0.05, 0.01, 0.11] };
const KNEEL_GUARD = { ...KNEEL, spine: [-0.08, 0.12, 0], lh: [-0.06, 0.05, 0.17], rh: [0.03, 0.03, 0.16] };
const kneelTime = (T) => T % 1.66;
const AIR = withP(STANCE, { hip: [0, 0.06, 0], lf: [0, 0.16, 0.08], rf: [0, 0.24, 0.02], spine: [0.1, 0, 0] });

// Procedural attack poses: W = wind-up, S = strike. Deltas on top of the base pose.
const ATTACKS = {
  clp: { base: KNEEL, W: { rh: [0, 0, -0.04] }, S: { lh: [0.02, -0.02, 0.3], spine: [0, -0.35, 0] } },
  chp: { base: CROUCH, W: { rh: [0.02, -0.1, -0.02], hip: [0, -0.02, 0] }, S: { rh: [-0.06, 0.38, 0.12], hip: [0, 0.14, 0.02], spine: [-0.2, 0.5, 0], head: [-0.3, 0, 0] } },
  lk: { base: STANCE, W: { lf: [0, 0.18, 0.02] }, S: { lf: [-0.02, 0.24, 0.36], spine: [-0.18, 0, 0], hip: [0, 0, -0.04] } },
  hk: { base: STANCE, W: { rf: [0.04, 0.25, 0.05], spine: [0, 0.3, 0] }, S: { rf: [0.05, 0.56, 0.48], spine: [-0.35, 0.8, 0.15], hipRot: [0, 0.7, 0], hip: [0, 0.02, -0.04], lh: [0.08, -0.02, -0.08], rh: [-0.04, -0.12, -0.05] } },
  clk: { base: CROUCH, W: {}, S: { lf: [0, 0.03, 0.34], hip: [0, 0, -0.05] } },
  chk: { base: CROUCH, W: { hip: [0, 0.02, 0] }, S: { rf: [0.06, 0.0, 0.8], lf: [0.02, 0, -0.02], spine: [-0.1, 0.35, 0], hip: [0, -0.02, 0.02], lh: [0.05, -0.15, 0.05] } },
  jlp: { base: AIR, W: {}, S: { lh: [-0.04, -0.06, 0.32], spine: [0.15, -0.3, 0] } },
  jhp: { base: AIR, W: { rh: [0, 0.12, -0.08] }, S: { rh: [-0.05, -0.12, 0.33], spine: [0.3, 0.4, 0] } },
  jlk: { base: AIR, W: {}, S: { lf: [0, -0.12, 0.34], spine: [-0.1, 0, 0] } },
  jhk: { base: AIR, W: { rf: [0, 0.1, 0] }, S: { rf: [0.04, 0.02, 0.62], lf: [0, 0.05, -0.05], spine: [-0.2, 0.5, 0], body: [0.2, 0, 0, 0, 0] } },
};

// Clip-driven attacks: [clip, startupFrom, activeAt, activeTo, recoveryTo], per character.
const AIRCLIP = { lockXZ: true, clampUp: true };
// Air punches: the legs stay in the jump (Mixamo "Jumping", same timing as the 'air' pose so
// nothing jumps) and the upper body throws a real punch from a punch clip (layered).
const AIR_UPPER = { airUpper: true };
const SOMERSAULT = Math.PI * 2;
// Parts of Trump's own clips the game plays: [from, to] seconds.
const TRUMP_LAUGH = [0.3, 5.4], TRUMP_FOLD = [1.0, 16.5];
// Legs of the jump at this point of the arc (0.55-1.05 s of "Jumping").
function jumpTime(f) {
  const c = CHARACTERS[f.char];
  return 0.55 + clamp01((c.jumpVy - f.vy) / (2 * c.jumpVy)) * 0.5;
}
// Body pitch of the forward-jump somersault (render-side angle, see view.js), with the pivot
// at the waist.
function flipBody(f) {
  return [f.flip || 0, 0, 0, 0, 0.9];
}
// [clip, startupFrom, activeAt, activeTo, recoveryTo, yaw, rampYaw, opts]: the clip time at
// the start of the move, at the hit, at the end of the hit and at the end of the recovery. yaw
// turns the clip (radians, negative = towards the camera, mirrored for the fighter facing left).
// Both fighters use the Mixamo moves (converted with tools/mixamo/convert.cjs).
const TRAVEL = { lockXZ: true };   // the game moves the fighter; the clip's own travel is removed
const CROUCH_UPPER = { crouchUpper: true };
// Crouching kick and sweep: the crouch's own legs, the front foot shot out along the floor by
// leg IK (reach, model units); the sweep also turns the body a full circle on the floor.
const LOW = { crouchKick: { reach: 0.27, lean: -0.04 } };
const SWEEP = { crouchKick: { reach: 0.3, lean: -0.08, spin: Math.PI * 2 } };
const LOW_FAR = { crouchKick: { reach: 0.31, lean: -0.07 } };
const MIXAMO_ATTACKS = {
  // Jab string from "Quad Punch": pressing LP again chains to the next of its four punches.
  lp: ['Quad_Punch', 0.36, 0.5, 0.56, 0.66],
  lp2: ['Quad_Punch', 0.58, 0.7, 0.75, 0.86],
  lp3: ['Quad_Punch', 0.8, 0.92, 0.98, 1.06],
  lp4: ['Quad_Punch', 1.04, 1.2, 1.26, 1.5],
  hp: ['Boxing', 0.2, 0.6, 0.72, 1.6],                        // lunging straight
  lk: ['Martelo_2', 0.22, 0.45, 0.58, 1.25],                  // capoeira "martelo"
  hk: ['Inside_Crescent_Kick', 0.95, 1.32, 1.45, 2.3],        // hop and spinning crescent
  fk: ['Kicking', 0.45, 1.18, 1.36, 1.75, 0, false, TRAVEL],  // VOADORA: run-up jumping kick
  cw: ['Martelo_Do_Chau_Sem_Mao', 0.3, 1.12, 1.3, 2.1, 0, false, TRAVEL], // ESTRELA
  // Rising punch out of the crouch.
  chp: ['box_02', 1.0, 1.75, 1.95, 2.35],
  // Crouching moves. Punches: the legs stay in the crouch (Mixamo "Crouch Idle") and the upper
  // body plays a real punch (layered). Kick and sweep: the low slide of "Running Slide", held in
  // place; the sweep also spins the body a full turn on the floor.
  clp: ['Punching', 0.2, 0.4, 0.46, 0.7, 0, false, CROUCH_UPPER],
  clp2: ['Quad_Punch', 0.58, 0.7, 0.75, 0.86, 0, false, CROUCH_UPPER],
  clk: ['Crouch_Idle', 0.5, 0.5, 0.5, 0.5, 0, false, LOW],
  chk: ['Leg_Sweep_360', 0.8, 1.25, 1.4, 1.95, 0, false, TRAVEL], // RASTEIRA (Mixamo "Leg Sweep")
  low: ['Mma_Low_Kick', 0.3, 0.56, 0.64, 1.1, 0, false, TRAVEL],      // CHUTE BAIXO (Mixamo "Mma Kick")
  // ESQUIVA: the deep duck from Mixamo "Dodging" (the game slides the fighter back).
  dodge: ['Dodging', 0.05, 0.55, 0.55, 0.75, 0, false, TRAVEL],
  // RASTEIRA DESLIZANTE (out of the CORRIDINHA): feet first along the floor (Mixamo "Running Slide").
  slide: ['Running_Slide', 0.05, 0.3, 0.75, 1.3, 0, false, TRAVEL],
  // Air kicks: only the airborne part, with the clip's own travel and height taken out.
  jlk: ['Kicking', 0.95, 1.2, 1.32, 1.42, 0, false, AIRCLIP],
  jhk: ['Inside_Crescent_Kick', 1.12, 1.32, 1.45, 1.58, 0, false, AIRCLIP],
  // Air punches: a jab and a long straight thrown from the jump.
  jlp: ['Punching', 0.2, 0.4, 0.46, 0.7, 0, false, AIR_UPPER],
  jhp: ['Boxing', 0.2, 0.6, 0.72, 1.0, 0, false, AIR_UPPER],
  // Direction moves: CRUZADO (the punch of the boxing guard, with a step in), UPPER (out of
  // "Elbow Uppercut Combo"), CHUTE POR CIMA (axe kick).
  cross: ['Boxing_Guard_A', 0.15, 0.4, 0.5, 0.9, 0, false, TRAVEL],
  upper: ['Elbow_Uppercut_Combo', 1.0, 1.33, 1.43, 1.9, 0, false, TRAVEL],
  over: ['MA_Tkd_Axe_Kick', 0.9, 1.3, 1.42, 1.65, 0, false, TRAVEL],
};
// Each fighter swaps a few moves for their own (Mixamo clips the player picked).
const PEC = 'Punch_To_Elbow_Combo';
// Kicks from the Motifect martial arts pack: [clip, startupFrom, activeAt, activeTo, recoveryTo].
const MA = {
  sideKick: ['MA_Tkd_Side_Kick', 0.5, 0.82, 0.92, 1.4, 0, false, TRAVEL],
  roundHigh: ['MA_Tkd_Roundhouse_High', 0.7, 1.0, 1.08, 1.6, 0, false, TRAVEL],
  backKick: ['MA_Tkd_Back_Kick', 0.8, 1.18, 1.26, 1.7, 0, false, TRAVEL],
  axeKick: ['MA_Tkd_Axe_Kick', 0.9, 1.3, 1.42, 1.65, 0, false, TRAVEL],
  spinHeel: ['MA_Tkd_Spinning_Heel_Kick', 1.4, 1.95, 2.05, 2.5, 0, false, TRAVEL],
  frontHigh: ['MA_Tkd_Front_Kick_High', 0.3, 0.6, 0.68, 1.0, 0, false, TRAVEL],
  teep: ['MA_Muay_Thai_Teep', 0.45, 0.85, 0.95, 1.5, 0, false, TRAVEL],
  mtRound: ['MA_Muay_Thai_Roundhouse', 2.25, 2.6, 2.7, 3.3, 0, false, TRAVEL],
  bodyKick: ['MA_Muay_Thai_Body_Kick', 0.6, 1.0, 1.08, 1.6, 0, false, TRAVEL],
  jumpFront: ['MA_Tkd_Jump_Front_Kick', 0.9, 1.5, 1.62, 2.1, 0, false, TRAVEL],
  jumpSpin: ['MA_Tkd_Jump_Spinning_Kick', 1.5, 2.25, 2.35, 2.8, 0, false, TRAVEL],
};
const FFA = 'Fist_Fight_A', FFA_M = 'Fist_Fight_A_Mirror', KJU = 'Knee_Jabs_To_Uppercut', UJ = 'Uppercut_Jab', EUC = 'Elbow_Uppercut_Combo';
// Front kick: guard, knee up, leg straight out (foot highest at 1.15-1.25 s), back down.
const FRONT_KICK = ['Front_Kick', 0.9, 1.2, 1.28, 1.6, 0, false, TRAVEL];
const FRONT_KICK_MIRROR = ['Front_Kick_Mirror', 0.9, 1.2, 1.28, 1.6, 0, false, TRAVEL];
// Uppercut out of the crouch, from Mixamo "Uppercut Jab".
const UPPERCUT = [UJ, 0.5, 0.86, 0.95, 1.3, 0, false, TRAVEL];
const CLIP_ATTACKS = {
  hotmonster: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_HookHead_R_M', 0.08, 0.32, 0.38, 0.7, 0, false, TRAVEL],     // PATADA DO MONSTRO (Fight Animations pack)
    sp2: ['G_Uppercut', 0.3, 0.55, 0.65, 1.2, 0, false, TRAVEL],       // MORDIDA DO MONSTRO
    sp3: ['Leg_Sweep_360', 0.8, 1.25, 1.4, 1.95, 0, false, TRAVEL],    // PATADA RASTEIRA
    tc3: ['G_Uppercut', 0.3, 0.55, 0.65, 1.2, 0, false, TRAVEL],       // PATADA DO MONSTRO: rising uppercut
    // Jab string mixes in the hooks from "Fist Fight A".
    lp2: [FFA, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL],
    lp3: [FFA, 2.55, 2.7, 2.76, 2.95, 0, false, TRAVEL],
    lk: [FFA, 3.38, 3.6, 3.72, 3.95, 0, false, TRAVEL],     // snap kick from "Fist Fight A"
    hk: ['Martelo_2', 0.1, 0.45, 0.62, 1.3],
    hp: [UJ, 1.7, 1.98, 2.06, 2.45, 0, false, TRAVEL],    // long straight from "Uppercut Jab"
    // SOCO+ again and again: straight, hook, hook with the other hand ("Fist Fight A" mirrored in Blender).
    hp2: [FFA, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL], hp3: [FFA_M, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL],
    chp: UPPERCUT,
    tc: ['Boxing', 0.2, 0.6, 0.72, 1.5, 0, false, TRAVEL],  // FÚRIA DO MONSTRO: lunging haymaker
    tc2: MA.spinHeel,
    // TERREMOTO: the Motifect hammer fist from above ("gravity crush"), then the pounce ("beast pounce").
    q1: ['MO_gravity_crush', 2.25, 2.98, 3.1, 3.6, 0, false, TRAVEL],
    q2: ['MO_beast_pounce', 1.5, 2.5, 2.62, 3.1, 0, false, TRAVEL],
  },
  flash: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_SuperMan_Punch_R', 0.15, 0.45, 0.52, 0.85, 0, false, TRAVEL], // SUPERMAN (Fight Animations pack)
    sp2: ['G_Elbow_Uppercut', 0.4, 0.68, 0.78, 1.3, 0, false, TRAVEL], // RAIO SUBINDO
    sp3: ['Hurricane_Kick', 0.35, 0.6, 1.25, 1.83, 0, false, TRAVEL],  // CHUTE RELÂMPAGO (three hits while it spins)
    tc3: ['G_Elbow_Uppercut', 0.4, 0.68, 0.78, 1.3, 0, false, TRAVEL], // RAIO: rising elbow
    fk: ['Flying_Kick', 0.0, 0.42, 0.56, 1.1, 0, false, TRAVEL], // VOADORA: flying kick
    // "Elbow Uppercut Combo": the elbow is his strong punch, the uppercut his crouching one.
    hp: [EUC, 0.35, 0.7, 0.8, 1.05, 0, false, TRAVEL],
    chp: [EUC, 1.0, 1.33, 1.43, 1.9, 0, false, TRAVEL],
    tc: [EUC, 0.95, 1.33, 1.43, 1.9, 0, false, TRAVEL],   // UPPER RELÂMPAGO: the uppercut after the elbow
    lk: MA.sideKick, hk: MA.roundHigh,
    tc2: ['Hurricane_Kick', 0.35, 1.0, 1.25, 1.83, 0, false, TRAVEL], // hurricane kick (Mixamo)
    q1: MA.backKick, q2: MA.jumpSpin,                                     // PIRUETA ELÉTRICA
  },
  hgl: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_Block_Idle', 0.0, 0.9, 0.9, 1.0, 0, false, TRAVEL],           // GARANTIA: the guard stance (Fight Animations pack)
    sp4c: ['FA_90R_UpperCut', 0.2, 0.4, 0.48, 0.8, 0, false, TRAVEL],       // GARANTIA: the counter uppercut
    sp2: ['Illegal_Headbutt', 0.2, 0.84, 0.92, 1.45, 0, false, TRAVEL], // MACACO HIDRÁULICO
    sp3: ['Fireball', 0.9, 2.05, 2.15, 3.0, 0, false, TRAVEL],          // PNEU: rolls it off both hands
    tc3: ['G_Hook_Punch', 0.85, 1.1, 1.2, 1.6, 0, false, TRAVEL],     // PARAFUSADA: hook
    hp: ['Illegal_Headbutt', 0.4, 0.84, 0.92, 1.4, 0, false, TRAVEL],    // headbutt
    tc: ['Illegal_Headbutt', 0.2, 0.84, 0.92, 1.45, 0, false, TRAVEL],
    // Front kick (Mixamo "Kicking"); kicking again throws it with the other leg (the same clip
    // mirrored in Blender: tools/blender/mirror_anim.py).
    lk: FRONT_KICK, lk2: FRONT_KICK_MIRROR,
    hk: MA.mtRound, tc2: MA.axeKick,
    jhk: ['Flying_Bicycle_Kick', 0.0, 0.3, 0.45, 0.66, 0, false, AIRCLIP], // bicycle kick in the air
    special: ['Running_Slide', 0.05, 0.3, 0.75, 1.3, 0, false, TRAVEL],   // CARRINHO
    dodge: ['Long_Right_Side_Step', 0.05, 0.4, 0.4, 0.8, 0, false, TRAVEL],
    // REVISÃO COMPLETA: the cross of "Jab Cross" and the lunging straight of "Boxing", screwdriver in hand.
    q1: ['G_Jab_Cross', 0.5, 0.71, 0.8, 1.1, 0, false, { ...TRAVEL, hand: 'screwdriver' }],
    q2: ['Boxing', 0.2, 0.68, 0.78, 1.5, 0, false, { ...TRAVEL, hand: 'screwdriver' }],
  },
  davidson: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_BTwist_Kick', 0.2, 0.58, 0.74, 1.1, 0, false, TRAVEL],       // PARAFUSO (Fight Animations pack)
    sp2: MA.spinHeel,                                                    // MEIA-LUA
    sp3: ['Leg_Sweep_360', 0.8, 1.25, 1.4, 1.95, 0, false, TRAVEL],    // RASTEIRA
    tc3: [EUC, 1.0, 1.33, 1.43, 1.9, 0, false, TRAVEL],              // BOLADÃO: rising uppercut
    lk: ['Pontera', 0.2, 0.52, 0.68, 1.05, 0, false, TRAVEL],           // ponteira (front kick)
    // SOCO+ again and again: straight, hook, hook with the other hand ("Fist Fight A" mirrored in Blender).
    hp2: [FFA, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL], hp3: [FFA_M, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL],
    hk: ['Chapa_Giratoria', 1.2, 1.76, 1.92, 2.3, 0, false, TRAVEL],    // chapa giratória
    tc: ['Chapa_Giratoria', 1.0, 1.76, 1.92, 2.3, 0, false, TRAVEL],
    tc2: MA.jumpSpin,
    special: ['Chapa_Giratoria', 0.9, 1.76, 1.92, 2.3, 0, false, TRAVEL],
    q1: ['Queshada_1', 1.75, 2.1, 2.2, 2.6, 0, false, TRAVEL],          // MALANDRAGEM: queixada
    q2: ['Armada', 0.3, 1.22, 1.32, 1.63, 0, false, TRAVEL],            // then the armada
  },
  anderon: {
    ...MIXAMO_ATTACKS,
    sp2: MA.jumpFront,                                                   // JOELHADA VOADORA
    sp3: ['Martelo_2', 0.1, 0.45, 0.62, 1.3, 0, false, TRAVEL],        // MARTELO
    sp4: ['RK_RoundHouseKick', 7.0, 7.86, 7.96, 8.4, 0, false, TRAVEL], // CHUTE TORNADO (Rokoko mocap)
    tc3: ['G_Uppercut', 0.3, 0.55, 0.65, 1.2, 0, false, TRAVEL],       // SAIDEIRA: uppercut
    // Mixamo "Punching" opens the jab string, then the hooks of "Punch To Elbow Combo".
    lp: ['Punching', 0.2, 0.4, 0.46, 0.7],
    lp2: [PEC, 0.85, 1.08, 1.14, 1.4, 0, false, TRAVEL],
    lp3: [PEC, 1.6, 1.86, 1.92, 2.1, 0, false, TRAVEL],
    lp4: [PEC, 2.1, 2.34, 2.4, 2.6, 0, false, TRAVEL],
    hp: [PEC, 2.65, 2.94, 3.02, 3.4, 0, false, TRAVEL],     // elbow
    hk: ['Armada', 0.55, 1.22, 1.32, 1.63, 0, false, TRAVEL], // capoeira "armada"
    tc: ['Armada', 0.3, 1.22, 1.32, 1.63, 0, false, TRAVEL],
    special: ['Armada', 0.25, 1.22, 1.32, 1.63, 0, false, TRAVEL],
    tc2: MA.mtRound,
    // RODA DE CAPOEIRA: meia-lua de frente, then meia-lua de compasso.
    q1: ['Meia_Lua_De_Frente', 0.6, 0.95, 1.05, 1.6, 0, false, TRAVEL],
    q2: ['Meia_Lua_De_Compasso', 0.5, 1.18, 1.28, 1.73, 0, false, TRAVEL],
  },
  // Genildo (boxing and muay thai): Mixamo clips G_* (tools/mixamo/in), all with the feet on the
  // floor. Times from the point where the fist or foot is furthest forward.
  genildo: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_SpiningHookKick', 0.25, 0.7, 0.76, 1.1, 0, false, TRAVEL],  // GIRO DA VIATURA (Fight Animations pack)
    sp2: ['G_Elbow_Uppercut', 0.4, 0.68, 0.78, 1.3, 0, false, TRAVEL], // ENQUADRO NO ALTO
    tc3: UPPERCUT,                                                       // ABORDAGEM: uppercut
    // SOCO again and again: jab, the cross of "Jab Cross", a hook to the head.
    lp: ['G_Lead_Jab', 0.15, 0.33, 0.42, 0.85, 0, false, TRAVEL],
    lp2: ['G_Jab_Cross', 0.5, 0.68, 0.76, 1.1, 0, false, TRAVEL],
    lp3: ['G_Hook_Head', 0.25, 0.48, 0.56, 0.95, 0, false, TRAVEL],
    lp4: ['G_Jab_Cross', 0.5, 0.68, 0.76, 1.1, 0, false, TRAVEL],
    // SOCO+: right cross, then a hook (alternating).
    hp: ['G_Cross_Punch', 0.75, 1.1, 1.2, 1.6, 0, false, TRAVEL],
    hp2: ['G_Hook_Punch', 0.85, 1.1, 1.2, 1.6, 0, false, TRAVEL],
    clp: ['G_Body_Jab_Cross', 0.2, 0.42, 0.5, 0.8, 0, false, CROUCH_UPPER],
    lk: ['G_Roundhouse_Front', 0.6, 0.97, 1.07, 1.5, 0, false, TRAVEL],   // mid kick
    hk: ['G_Roundhouse_Kick', 0.6, 1.03, 1.12, 1.7, 0, false, TRAVEL],    // high roundhouse
    chp: ['G_Uppercut', 0.3, 0.55, 0.65, 1.2, 0, false, TRAVEL],          // uppercut (launches)
    tc: ['G_Elbow_Uppercut', 0.4, 0.68, 0.78, 1.3, 0, false, TRAVEL],     // ENQUADRO: rising elbow
    tc2: ['G_Muay_Thai_Knee', 0.35, 0.7, 0.8, 1.4, 0, false, TRAVEL],     // muay thai knee (knocks down)
    fk: MA.jumpFront,
    // BACULEJO: a knee in the clinch ("Knee Jabs To Uppercut"), then the pistol brought down from
    // above with the right hand (Motifect "magic sword slash").
    q1: [KJU, 1.3, 1.68, 1.78, 2.05, 0, false, TRAVEL],
    q2: ['MO_magic_sword_slash', 0.7, 1.6, 1.75, 2.3, 0, false, { ...TRAVEL, hand: 'gun', grip: true }],
  },
  hallsmonster: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_Tornado720_R', 0.1, 0.55, 1.0, 1.45, 0, false, TRAVEL],      // FURACÃO MENTOLADO (Fight Animations pack)
    sp2: ['G_Uppercut', 0.3, 0.55, 0.65, 1.2, 0, false, TRAVEL],       // PIRULITO
    sp3: ['Fireball', 0.9, 2.05, 2.15, 3.0, 0, false, TRAVEL],          // BALA DE GOMA
    tc3: ['G_Cross_Punch', 0.75, 1.1, 1.2, 1.6, 0, false, TRAVEL],  // HEADSHOT: cross
    hp: [UJ, 1.7, 1.98, 2.06, 2.45, 0, false, TRAVEL],   // long straight, then the hooks
    hp2: [FFA, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL], hp3: [FFA_M, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL],
    tc: [FFA, 2.45, 2.7, 2.76, 3.05, 0, false, TRAVEL],    // DOCE PANCADA: a big hook
    tc2: MA.spinHeel,
    special: ['Boxing', 0.2, 0.6, 0.72, 1.5, 0, false, TRAVEL], // TRUFADA
    // PIRULITADA: sword swings from Quaternius' UAL2 (CC0) with a giant lollipop: a forward slash,
    // then the big blow from above of "Sword Heavy Combo".
    q1: ['UAL2_Sword_Regular_A', 0.0, 0.25, 0.3, 0.43, -0.7, false, { ...TRAVEL, hand: 'pirulito' }],
    q2: ['UAL2_Sword_Heavy_Combo', 2.0, 2.65, 2.8, 3.5, 0, false, { ...TRAVEL, hand: 'pirulito' }],
  },
  // Gustavo (footballer): kicks. Double front kick (Mixamo, both kicks), high roundhouse that
  // launches, the strong front kick, and the spinning MMA kick as his special.
  gustavo: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_FrontKick_Jump', 0.15, 0.57, 0.64, 0.9, 0, false, TRAVEL],    // VOLEIO (Fight Animations pack)
    sp2: MA.jumpFront,                                                   // BICICLETA: jumping kick
    sp3: ['Running_Slide', 0.05, 0.3, 0.75, 1.3, 0, false, TRAVEL],     // CANETA: the slide (through the legs)
    tc3: ['Illegal_Headbutt', 0.4, 0.84, 0.92, 1.4, 0, false, TRAVEL],  // CABEÇADA: header
    lk: ['G_Double_Front_Kick', 0.3, 0.62, 0.7, 1.4, 0, false, TRAVEL],
    lk2: ['G_Double_Front_Kick', 0.72, 0.87, 0.95, 1.5, 0, false, TRAVEL],
    tc: ['G_Roundhouse_Kick', 0.6, 1.03, 1.12, 1.7, 0, false, TRAVEL],     // GOLAÇO
    tc2: FRONT_KICK,                                                        // CHUTÃO
    special: ['G_Mma_Roundhouse', 0.3, 0.73, 0.82, 1.5, 0, false, TRAVEL], // PEDALADA
    q1: ['Chapa_2', 0.2, 0.55, 0.65, 1.2, 0, false, TRAVEL],                // TIRO DE META: chapa
    q2: ['Goalkeeper_Drop_Kick', 1.3, 2.11, 2.2, 2.9, 0, false, TRAVEL],    // then the volley
  },
  // Arthur (kid footballer): kicks like Gustavo, but quicker; his super is the flying kick.
  arthur: {
    ...MIXAMO_ATTACKS,
    sp2: ['Illegal_Headbutt', 0.2, 0.84, 0.92, 1.45, 0, false, TRAVEL], // CABECEIO
    sp3: ['Leg_Sweep_360', 0.8, 1.25, 1.4, 1.95, 0, false, TRAVEL],     // CHUTE RASTEIRO
    tc3: MA.frontHigh,                                                       // CHAPÉU: rising high kick
    lk: ['G_Double_Front_Kick', 0.3, 0.62, 0.7, 1.4, 0, false, TRAVEL],
    lk2: ['G_Double_Front_Kick', 0.72, 0.87, 0.95, 1.5, 0, false, TRAVEL],
    tc: ['G_Roundhouse_Kick', 0.6, 1.03, 1.12, 1.7, 0, false, TRAVEL],     // TABELINHA
    tc2: MA.teep,                                                           // LANÇAMENTO
    special: MA.jumpSpin,                                                   // ELÁSTICO
    super: ['Flying_Kick', 0.0, 0.42, 0.62, 1.1, 0, false, TRAVEL],        // VOADORA!
    q1: MA.bodyKick,                                                        // TABELA: side-foot kick
    q2: ['G_Mma_Roundhouse', 0.3, 0.73, 0.82, 1.5, 0, false, TRAVEL],       // CHUTE DE PRIMEIRA
    sp4: ['RK_Throw_In', 5.9, 6.68, 6.75, 7.5, 0, false, TRAVEL],             // LATERAL (Rokoko mocap)
  },
  // KaZaA (the game's creator): a boxer; his super raises both hands and glitches the opponent.
  kazaa: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_BackFist_R', 0.05, 0.26, 0.32, 0.7, 0, false, TRAVEL],        // P2P: the backfist once back (Fight Animations pack)
    sp2: UPPERCUT,                                                       // OVERCLOCK
    sp3: ['MO_point_at_opponent', 0.6, 1.3, 1.5, 2.4, 0, false, TRAVEL], // POP-UP
    tc3: ['G_Uppercut', 0.3, 0.55, 0.65, 1.2, 0, false, TRAVEL],          // DEBUG: uppercut
    hp: ['G_Cross_Punch', 0.75, 1.1, 1.2, 1.6, 0, false, TRAVEL],
    hp2: ['G_Hook_Punch', 0.85, 1.1, 1.2, 1.6, 0, false, TRAVEL],
    tc: [FFA, 2.45, 2.7, 2.76, 3.05, 0, false, TRAVEL],                    // CTRL+ALT+DEL: a big hook
    tc2: MA.roundHigh,                                                      // REINICIAR
    special: [UJ, 1.5, 1.98, 2.06, 2.45, 0, false, TRAVEL],               // TELA AZUL: long lunging straight
    super: ['Magic_Attack_2H', 0.3, 1.4, 1.5, 2.1, 0, false, TRAVEL],     // BUG NO SISTEMA!
    // DOWNLOAD: both palms pushed out (Motifect "cast wind blast"), then the arm brought down from
    // above ("cast lightning bolt").
    q1: ['MO_cast_wind_blast', 2.2, 2.75, 2.9, 3.4, 0, false, TRAVEL],
    q2: ['MO_cast_lightning_bolt', 1.2, 2.15, 2.3, 2.9, 0, false, TRAVEL],
  },
  // Jorge (rock and capoeira): the Mixamo capoeira pack. Times where the foot is highest.
  jorge: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_AxeKick_Jump', 0.15, 0.73, 0.84, 1.05, 0, false, TRAVEL],      // MARTELO PUNK (Fight Animations pack)
    lk: ['Bencao', 0.25, 0.55, 0.65, 1.3, 0, false, TRAVEL],                // BÊNÇÃO: push kick
    hk: ['Queshada_1', 1.75, 2.05, 2.15, 2.6, 0, false, TRAVEL],            // QUEIXADA
    tc: ['Meia_Lua_De_Compasso', 0.5, 1.18, 1.28, 1.73, 0, false, TRAVEL],  // MEIA-LUA DE COMPASSO (launches)
    tc2: ['Chapeu_De_Couro', 0.4, 1.5, 1.6, 2.2, 0, false, TRAVEL],         // CHAPÉU DE COURO
    tc3: ['Meia_Lua_De_Frente', 0.6, 0.95, 1.05, 1.6, 0, false, TRAVEL],    // RABO DE ARRAIA
    sp2: ['Flip_Kick_Back', 0.5, 0.95, 1.1, 1.9, 0, false, TRAVEL],         // AÚ BATIDO: kick into a back flip
    sp3: ['Flip_Kick_Front', 0.4, 1.25, 1.45, 1.55, 0, false, TRAVEL],      // STAGE DIVE: front flip onto the opponent
    // GUITARRADA and SOLO FINAL: sword swings from Quaternius' Universal Animation Library 2 (CC0),
    // with the guitar held by the neck. The first swing turns the hips from -35 to +100 degrees: turned
    // 40 degrees towards the camera all along.
    gt1: ['UAL2_Sword_Regular_A', 0.0, 0.25, 0.3, 0.43, -0.7, false, { ...TRAVEL, hand: 'guitarra_bat' }],
    gt2: ['UAL2_Sword_Regular_C', 0.0, 0.65, 0.72, 1.1, 0, false, { ...TRAVEL, hand: 'guitarra_bat' }],
  },
  lula: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_HookBody_R_M', 0.08, 0.3, 0.36, 0.65, 0, false, TRAVEL],     // FAZ O PIX (Fight Animations pack)
    sp2: UPPERCUT,                                                       // PICANHA NO ALTO
    sp3: ['MO_point_at_opponent', 0.6, 1.3, 1.5, 2.4, 0, false, TRAVEL], // DISCURSO
    tc3: ['G_Hook_Punch', 0.85, 1.1, 1.2, 1.6, 0, false, TRAVEL],     // SOCO DO POVÃO: hook
    hp: [UJ, 1.7, 1.98, 2.06, 2.45, 0, false, TRAVEL],   // long straight, then the hooks
    hp2: [FFA, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL], hp3: [FFA_M, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL],
    tc: [FFA, 2.45, 2.7, 2.76, 3.05, 0, false, TRAVEL],    // COMPANHEIRADA: a big hook
    tc2: MA.mtRound,
    hk: ['RK_BigFrontKick', 3.55, 3.98, 4.08, 4.5, 0, false, TRAVEL], // big push kick (Rokoko mocap)
    special: ['Boxing', 0.2, 0.6, 0.72, 1.5, 0, false, TRAVEL], // PICANHA: heavy straight with a step in
    super: ['Faz_o_L', 0.0, 0.6, 0.7, 1.8, 0, false, { ...TRAVEL, lHand: true }], // FAZ O L! (made in Blender)
    q1: ['G_Body_Jab_Cross', 0.3, 0.7, 0.8, 1.1, 0, false, TRAVEL],        // PALANQUE: punch to the body
    q2: ['G_Uppercut', 0.3, 0.59, 0.7, 1.2, 0, false, TRAVEL],             // then the fist up high
  },
  trump: {
    ...MIXAMO_ATTACKS,
    sp4: ['FA_BackFist_180', 0.1, 0.37, 0.43, 0.75, 0, false, TRAVEL],      // DECRETO (Fight Animations pack)
    sp2: UPPERCUT,                                                       // VETO
    sp3: ['Fireball', 0.9, 2.05, 2.15, 3.0, 0, false, TRAVEL],          // TACADA DE GOLFE: a two-handed swing
    tc3: ['G_Hook_Head', 0.25, 0.48, 0.56, 0.95, 0, false, TRAVEL],     // TARIFA EXTRA: hook to the head
    // Straight cross from Quaternius' "Universal Animation Library" (CC0, converted from its
    // Unreal-style rig: tools/mixamo/convert.html, map "ual"); arm out 0.27-0.53 s.
    hp: ['UAL_Punch_Cross', 0.1, 0.27, 0.36, 0.85, 0, false, TRAVEL],
    // SOCO+ again and again: straight, hook, hook with the other hand ("Fist Fight A" mirrored in Blender).
    hp2: [FFA, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL], hp3: [FFA_M, 1.35, 1.55, 1.62, 1.85, 0, false, TRAVEL],
    tc: ['Boxing', 0.2, 0.6, 0.72, 1.5, 0, false, TRAVEL],      // ACORDO FECHADO: lunging haymaker
    tc2: MA.mtRound,
    hk: ['RK_BigFrontKick', 3.55, 3.98, 4.08, 4.5, 0, false, TRAVEL], // big push kick (Rokoko mocap)
    special: [UJ, 1.5, 1.98, 2.06, 2.45, 0, false, TRAVEL],   // TARIFAÇO: long lunging straight
    super: ['laugh_01', 1.6, 2.33, 2.45, 4.0, 0, false, TRAVEL], // laughs, points (arm out at 2.33 s), laughs
    // NEGOCIAÇÃO: the stiff-armed shove of Motifect "charge forward shoulder", then the backhand of
    // "shield bash".
    q1: ['MO_charge_forward_shoulder', 0.5, 1.1, 1.3, 1.8, 0, false, TRAVEL],
    q2: ['MO_shield_bash', 0.85, 1.2, 1.35, 1.9, 0, false, TRAVEL],
  },
};

// Clip time for sim frame x of a move: passes exactly through the move's keys (clip at the
// start, at the first and last active frame, at the end of the recovery), so the hit lands on
// the frame the clip shows it. Between the keys it follows a monotone cubic curve
// (Fritsch-Carlson) instead of straight lines: a start-up played 5x faster than authored used
// to drop to 1x on the impact frame, a visible jolt. Now the speed changes gradually.
function clipTimeAt(xs, ys, x) {
  // Drop empty segments (moves with no active frames).
  const X = [xs[0]], Y = [ys[0]];
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - X[X.length - 1] < 1e-6) { Y[Y.length - 1] = ys[i]; continue; }
    X.push(xs[i]); Y.push(ys[i]);
  }
  const n = X.length;
  if (n < 2) return Y[0];
  if (x <= X[0]) return Y[0];
  if (x >= X[n - 1]) return Y[n - 1];
  const h = [], d = [];
  for (let i = 0; i < n - 1; i++) { h.push(X[i + 1] - X[i]); d.push((Y[i + 1] - Y[i]) / h[i]); }
  if (d.some((v) => v < 0)) { // not monotone: straight lines, as before
    let i = 0; while (x > X[i + 1]) i++;
    return lerp(Y[i], Y[i + 1], (x - X[i]) / h[i]);
  }
  const tan = new Array(n);
  tan[0] = d[0]; tan[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] <= 0 || d[i] <= 0) { tan[i] = 0; continue; }
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    tan[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  let i = 0; while (x > X[i + 1]) i++;
  const s = (x - X[i]) / h[i], s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * Y[i] + (s3 - 2 * s2 + s) * h[i] * tan[i]
    + (-2 * s3 + 3 * s2) * Y[i + 1] + (s3 - s2) * h[i] * tan[i + 1];
}

function attackPose(f, m, t) {
  const set = CLIP_ATTACKS[f.char] || CLIP_ATTACKS.flash;
  // Chained repeats of the same move cycle through its variants (lp, lp2, lp3…).
  // The close SOCO+ (nhp) plays the fighter's own strong punch, faster (its frame data is shorter).
  const mv = f.mv === 'nhp' && !set.nhp ? 'hp' : f.mv;
  const variants = [set[mv], set[mv + '2'], set[mv + '3'], set[mv + '4']].filter(Boolean);
  // The strong punch alternates every time it is thrown (counted by view.js), not only in chains.
  const pick = mv === 'hp' && f.hpCount != null ? f.hpCount : f.chain;
  const ca = variants[pick % Math.max(1, variants.length)];
  if (ca) {
    const [clip, s0, a0, a1, r1, yaw = 0, ramp = false, opts = null] = ca;
    const S = m.startup, A = m.active, R = Math.max(1, m.recovery);
    const time = clipTimeAt([0, S, S + A, S + A + R], [s0, a0, a1, r1], f.sf);
    let k = 1;
    if (f.sf < S) k = ease(f.sf / S);
    else if (f.sf >= S + A) k = 1 - ease(clamp01((f.sf - S - A) / R));
    if (opts?.crouchUpper) {
      // Legs in the crouch, upper body from the punch clip; head kept up on the opponent.
      return { ...CLIP, clip: 'Crouch_Idle', clipTime: 0.5, upper: [clip, time],
        balancePunch: f.mv === 'clp' && (clip === 'Punching' || f.char === 'flash'), punchExtension: k,
        spine: [0.16 * k, 0, 0], head: [-0.25, 0, 0], blend: 0.05 };
    }
    if (opts?.airUpper) {
      return { ...CLIP, clip: 'Jumping', clipTime: jumpTime(f), ...AIRCLIP, upper: [clip, time], spine: [0.1 * k, 0, 0],
        balancePunch: f.mv === 'jlp' || f.mv === 'jhp', body: flipBody(f), blend: 0.06 };
    }
    if (opts?.crouchKick) {
      const ck = opts.crouchKick;
      // Spread knee extension over the wind-up instead of snapping straight halfway.
      if (f.mv === 'clk' && f.sf < S) k = f.sf / S;
      const P = { ...KNEEL, balanceGuardArms: f.mv === 'clk', clipTime: 0.5, legsIK: true, lf: [0, 0.02 * k, ck.reach * k], rf: [0, 0, 0], toe: [0.5 * k, 0],
        hip: [0, -0.01 * k, ck.lean * k], spine: [-0.14 + 0.12 * k, 0.25 * k, 0], blend: 0.05 };
      if (ck.spin) {
        const p = clamp01((f.sf - m.startup * 0.3) / (m.startup * 0.7 + m.active));
        P.clipYaw = ck.spin * ease(p);
        P.lh = [-0.02, -0.18, 0.1]; // a hand down to the floor while spinning
      }
      return P;
    }
    const P = { ...CLIP, clip, clipTime: time, clipYaw: (ramp ? yaw * k : yaw) * f.facing, ...opts };
    // An air kick thrown mid-somersault finishes the turn instead of snapping upright.
    if (m.air && f.flip) P.body = flipBody(f);
    return P;
  }
  const def = ATTACKS[f.mv];
  if (!def) return STANCE;
  const W = withP(def.base, def.W), S = withP(def.base, def.S);
  let p;
  if (f.sf < m.startup) p = mixPose(W, S, ease(clamp01(f.sf / m.startup) ** 2));
  else if (f.sf < m.startup + m.active || m.air) p = S;
  else p = mixPose(S, def.base, ease(clamp01((f.sf - m.startup - m.active) / Math.max(1, m.recovery))));
  p.alpha = 0.75;
  return p;
}

// A clip played once per blow of a multi-hit move: segment k runs from LEAD frames before blow k
// (from 0 for the first) to the next segment, keyed so each restart crossfades.
// clip = [name, start, strikeFrom, strikeTo, end]; hold: the frame each blow lands (default the
// blow's start) and how long it stays out.
function segment(t, starts, len, total, k, clip, lead = 8) {
  const [name, s0, a0, a1, r1] = clip;
  const last = k === starts.length - 1;
  const from = k === 0 ? 0 : starts[k] - lead;
  const to = last ? total : starts[k + 1] - lead;
  const time = clipTimeAt([from, starts[k], starts[k] + len, to], [k === 0 ? s0 : lerp(s0, a0, 0.5), a0, a1, last ? r1 : lerp(a1, r1, 0.5)], t);
  return { ...CLIP, clip: name, clipTime: time, lockXZ: true, key: `max:${k}`, blend: 0.08 };
}
// Between throws, bring the hands back to the next wind-up before the next segment starts.
function repeatedThrow(t, shots, total, clip) {
  const lead = 4;
  const active = 2;
  const index = segmentOf(t, shots, lead);
  const [name, start, release, follow, end] = clip;
  const repeatStart = lerp(start, release, 0.88);
  const next = shots[index + 1];
  const first = index === 0;
  const throwFrame = shots[index];
  const windupFrame = first ? 0 : throwFrame - lead;
  const recoveryEnd = next === undefined ? total : next - lead;
  const pose = { ...CLIP, clip: name, lockXZ: true, key: 'max:throw', blend: 0.08 };
  if (t < throwFrame) {
    pose.clipTime = lerp(first ? start : repeatStart, release, (t - windupFrame) / (throwFrame - windupFrame));
  } else if (t < throwFrame + active) {
    pose.clipTime = lerp(release, follow, (t - throwFrame) / active);
  } else {
    const progress = clamp01((t - throwFrame - active) / Math.max(1, recoveryEnd - throwFrame - active));
    pose.clipTime = lerp(follow, next === undefined ? end : repeatStart, progress);
  }
  return pose;
}
function segmentOf(t, starts, lead = 8) {
  let k = 0;
  for (let i = 1; i < starts.length; i++) if (t >= starts[i] - lead) k = i;
  return k;
}

// Carry the outgoing clip into the first five frames of the next movement.
function enterClip(pose, frame, start, previous) {
  const progress = (frame - start + 1) / 5;
  if (progress >= 1) return pose;
  const source = previous(start - 1);
  return { ...pose, transition: { source, weight: ease(progress) } };
}

// SUPER MÁXIMO of each fighter.
function maxPose(f, m) {
  const t = f.sf;
  const total = m.startup + m.active + m.recovery;
  const k = (a, b, x) => a + (b - a) * clamp01(x);
  if (f.char === 'arthur' || f.char === 'flash') {
    // HAT-TRICK: VOADORA, ELÁSTICO in the air, VOADORA. Flash: three shoulder dashes.
    const starts = m.hits.map((h) => m.startup + h);
    const s = segmentOf(t, starts);
    if (f.char === 'flash') return { ...CLIP, clip: 'run', clipTime: ((t / 60) * 2.4) % 1.25, spine: [0.34, -0.3, 0], alpha: 0.6, key: `max:${s}` };
    const clips = [CLIP_ATTACKS.arthur.super, MA.jumpSpin, CLIP_ATTACKS.arthur.super];
    const pose = segment(t, starts, m.win, total, s, clips[s]);
    if (s === 0) return pose;
    return enterClip(pose, t, starts[s] - 8, sf => maxPose({ ...f, sf }, m));
  }
  if (f.char === 'hallsmonster') {
    // CAIXA DE BOMBONS: the Fireball push once per bonbon, a new one in hand each time.
    const shots = m.burst.frames;
    const s = segmentOf(t, shots, 4);
    const P = repeatedThrow(t, shots, total, ['Fireball', 0.9, 2.05, 2.15, 3.0]);
    return { ...P, hand: t < shots[s] ? 'chocolate' : null };
  }
  if (f.char === 'gustavo') {
    // CHUTE A GOL: two drop kicks, then a bicycle kick for the last ball.
    const shots = m.burst.frames;
    const s = segmentOf(t, shots, 14);
    if (s < 2) {
      const P = segment(t, shots, 2, total, s, ['Goalkeeper_Drop_Kick', 0.55, 2.15, 2.2, 3.3], s === 1 ? 10 : 8);
      return { ...P, hand: s === 0 && P.clipTime < 0.95 ? 'bola' : null };
    }
    const time = t < shots[2] ? k(0.0, 0.36, (t - shots[2] + 14) / 14) : k(0.36, 0.67, (t - shots[2]) / 12);
    return enterClip({ ...CLIP, clip: 'Flying_Bicycle_Kick', clipTime: time, lockXZ: true, key: 'max:2', blend: 0.08 }, t, shots[2] - 14, sf => maxPose({ ...f, sf }, m));
  }
  if (f.char === 'hotmonster') {
    // TEMPESTADE DE RAÇÃO: the rain clip, arms up for the whole storm.
    const end = m.rain.frames[m.rain.frames.length - 1];
    const time = t < 20 ? k(0.3, 0.85, t / 20) : t < end ? k(0.85, 1.0, (t - 20) / (end - 20)) : t < end + 8 ? k(1.0, 1.4, (t - end) / 8) : k(1.4, 2.1, (t - end - 8) / Math.max(1, total - end - 8));
    return { ...CLIP, clip: 'Magic_Attack_2H', clipTime: time, lockXZ: true, blend: 0.1 };
  }
  if (f.char === 'genildo') return specialPose(f, m); // OPERAÇÃO POLICIAL: the pistol, shot after shot
  if (f.char === 'hgl') {
    // OFICINA COMPLETA: the baseball pitch once per tool (the screwdriver in hand first).
    const shots = m.burst.frames;
    const s = segmentOf(t, shots, 4);
    const P = repeatedThrow(t, shots, total, ['pitch_baseball', 1.0, 1.84, 1.9, 2.6]);
    return { ...P, hand: s === 0 && t < shots[0] ? 'screwdriver' : null };
  }
  // A move played later on its own frame data: frames from `from` on, as if it started there.
  const later = (mv, from, startup, recovery) => attackPose({ ...f, mv, sf: Math.max(0, t - from) }, { startup, active: m.active, recovery });
  if (f.char === 'anderon') {
    // LIGAÇÃO DE VÍDEO: the phone call (healing), then hangs up and throws the ARMADA.
    const armadaFrom = m.startup - 18;
    if (t < armadaFrom) {
      const time = t < 14 ? k(0, 4.2, t / 14) : k(4.2, 7.0, (t - 14) / (armadaFrom - 14));
      return { ...CLIP, clip: 'Talking_On_A_Cell_Phone', clipTime: time, lockXZ: true, hand: t >= 4 && t < armadaFrom - 2 ? 'phone' : null, blend: 0.12 };
    }
    return enterClip({ ...later('special', armadaFrom, 18, m.recovery), key: 'max:armada', blend: 0.1 }, t, armadaFrom, sf => maxPose({ ...f, sf }, m));
  }
  if (f.char === 'davidson') {
    // NUVEM DE FUMAÇA: crouches into the smoke (not drawn while gone, see view.js), then the CHAPA
    // out of the second cloud behind the opponent.
    const [, back] = m.vanish;
    if (t < back) return { ...CLIP, clip: 'Crouch_Idle', clipTime: 0.5, lockXZ: true, blend: 0.1 };
    return enterClip({ ...later('special', back, m.startup - back, m.recovery), key: 'max:chapa', blend: 0.02 }, t, back, sf => maxPose({ ...f, sf }, m));
  }
  if (f.char === 'trump') {
    // MURO NA FRONTEIRA: points up at the sky, then laughs while the wall comes down.
    return attackPose({ ...f, mv: 'super' }, { startup: m.startup, active: 4, recovery: m.recovery - 4 });
  }
  if (f.char === 'kazaa') {
    // TELA AZUL DA MORTE: both hands up for the whole crash.
    return attackPose({ ...f, mv: 'super' }, m, 0);
  }
  if (f.char === 'jorge') {
    // SHOW DE ROCK: plays the guitar through the four chords, then raises it over his head and
    // smashes it on the floor (Mixamo "Standing 2H Magic Attack": both arms up, then down).
    const smashAt = m.startup + m.active + 16;
    if (t < smashAt - 14) return { ...CLIP, clip: 'Guitar_Playing', clipTime: 0.3 + (t / 60) * 1.2, lockXZ: true, hand: 'guitarra', blend: 0.12 };
    const time = t < smashAt ? k(0.5, 1.0, (t - smashAt + 14) / 14) : k(1.0, 2.1, (t - smashAt) / Math.max(1, total - smashAt));
    return enterClip({ ...CLIP, clip: 'Magic_Attack_2H', clipTime: time, lockXZ: true, hand: t < smashAt ? 'guitarra' : null, key: 'max:smash', blend: 0.1 }, t, smashAt - 14, sf => maxPose({ ...f, sf }, m));
  }
  if (f.char === 'lula') {
    // FAZ O L GIGANTE: the FAZ O L! gesture on the max's timing, held longer to the camera.
    const P = attackPose({ ...f, mv: 'super' }, m, 0);
    const S = m.startup, hold = S + m.active + 34, end = total;
    const e = t < S ? ease(clamp01(t / S)) : t < hold ? 1 : 1 - ease(clamp01((t - hold) / Math.max(1, end - hold)));
    P.clipYaw = -f.facing * 0.86 * e;
    return P;
  }
  return attackPose({ ...f, mv: 'super' }, m, 0);
}

function specialPose(f, m) {
  const t = f.sf;
  if (f.char === 'genildo' && (f.mv === 'special' || f.mv === 'super' || f.mv === 'max')) {
    // "Pistol Fire" (the clip the player sent, a .glb: tools/mixamo/in_glb): raises the gun and
    // aims (0-0.25 s), the shot kicks the arms up (0.25-0.5 s), then settles (to 0.95 s). Each
    // shot of the burst plays the kick again; the pistol is put away at the end of the recovery.
    const shots = f.mv === 'special' ? [m.projectile.at] : m.burst.frames;
    const total = m.startup + m.active + m.recovery;
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const last = shots.filter((s) => t >= s).pop();
    const AIM = 0.25, KICK = 0.5;
    let time;
    if (last == null) time = k(0, AIM, t / shots[0]);
    else if (last !== shots[shots.length - 1]) time = k(AIM, KICK, (t - last) / (shots[shots.indexOf(last) + 1] - last));
    else time = k(AIM, 0.95, (t - last) / Math.max(1, total - last));
    const holding = t < total - 6;
    return { ...CLIP, clip: 'Pistol_Fire', clipTime: time, lockXZ: true, hand: holding ? 'gun' : null, grip: clamp01((total - 1 - t) / 6), blend: 0.12 };
  }
  if (f.char === 'anderon' && f.mv === 'special') return attackPose(f, m, 0); // ARMADA
  if (f.char === 'hgl' && f.mv === 'special') return attackPose(f, m, 0); // CARRINHO
  if (f.char === 'davidson' && f.mv === 'special') return attackPose(f, m, 0); // CHAPA GIRATÓRIA
  if (f.char === 'davidson' && f.mv === 'super') {
    // Mixamo "Smoking": lights up (1-3.5 s), two long drags (3.5-8.5 s), then lowers the hand.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const time = t < 30 ? k(1.0, 3.5, t / 30) : t < 110 ? k(3.5, 8.6, (t - 30) / 80) : k(8.6, 9.2, (t - 110) / 16);
    // What the joint does at this point: lighter flame, a drag (glowing tip), blowing smoke.
    const smoke = time >= 1.4 && time < 3.4 ? 'light' : (time >= 3.5 && time < 4.3) || (time >= 6.0 && time < 7.7) ? 'drag'
      : (time >= 4.4 && time < 5.8) || time >= 7.9 ? 'blow' : 'hold';
    const breath = smoke === 'drag' ? -0.045 : smoke === 'blow' ? 0.035 : 0;
    return { ...CLIP, clip: 'Smoking', clipTime: time, lockXZ: true, hand: 'joint', smoke,
      spine: [breath, 0, 0], blend: 0.12 };
  }
  if (f.char === 'hallsmonster' && f.mv === 'special') return attackPose(f, m, 0); // TRUFADA
  if (f.char === 'gustavo' && f.mv === 'special') return attackPose(f, m, 0); // PEDALADA
  if (f.char === 'jorge' && f.mv === 'special') {
    // POWER CHORD: Mixamo "Guitar Playing" (the guitar drawn in his hands); the chord rings on
    // the frame the wave leaves.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const at = m.projectile.at;
    const time = t < at ? k(0.2, 0.9, t / at) : k(0.9, 1.7, (t - at) / m.recovery);
    return { ...CLIP, clip: 'Guitar_Playing', clipTime: time, lockXZ: true, hand: t < at + m.recovery - 4 ? 'guitarra' : null, blend: 0.1 };
  }
  if (f.char === 'jorge' && f.mv === 'super') {
    // MOSH PIT: meia-lua de frente, chapa, then the parafuso (a jumping spin kick).
    const total = m.startup + m.active + m.recovery;
    const starts = m.hits.map((h) => m.startup + h);
    const s = segmentOf(t, starts);
    const clips = [['Meia_Lua_De_Frente', 0.6, 0.95, 1.05, 1.6], ['Chapa_2', 0.2, 0.55, 0.65, 1.05], MA.jumpSpin];
    const pose = segment(t, starts, m.win, total, s, clips[s]);
    if (s === 0) return pose;
    return enterClip(pose, t, starts[s] - 8, sf => specialPose({ ...f, sf }, m));
  }
  // Arthur (ELÁSTICO, VOADORA!) and KaZaA (TELA AZUL, BUG NO SISTEMA!): plain clips.
  if (f.char === 'arthur' || f.char === 'kazaa') return attackPose(f, m, 0);
  if (f.char === 'gustavo' && f.mv === 'super') {
    // BICUDA!: Mixamo "Goalkeeper Drop Kick": holds the ball in both hands (until 0.95 s), drops
    // it and kicks it hard; the foot is at full stretch (2.15 s) on the frame the ball leaves.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const at = m.projectile.at;
    const time = t < at ? k(0.55, 2.15, t / at) : k(2.15, 3.3, (t - at) / m.recovery);
    return { ...CLIP, clip: 'Goalkeeper_Drop_Kick', clipTime: time, lockXZ: true, hand: time < 0.95 ? 'bola' : null, blend: 0.1 };
  }
  if (f.char === 'hallsmonster' && f.mv === 'super') {
    // CHOCOLATE DA CACAU SHOW!: Mixamo "Fireball" (gathers the hands at the hip, pushes them out
    // at 2.05 s) with the bonbon in hand until it leaves at the release.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const at = m.projectile.at;
    const time = t < at ? k(0.9, 2.05, t / at) : k(2.05, 3.0, (t - at) / m.recovery);
    return { ...CLIP, clip: 'Fireball', clipTime: time, lockXZ: true, hand: t < at ? 'chocolate' : null, blend: 0.1 };
  }
  if (f.char === 'hgl' && f.mv === 'super') {
    // The baseball pitch from his model: wind-up, release at 1.84 s (the frame the
    // screwdriver leaves his hand), follow-through.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const at = m.projectile.at;
    const time = t < at ? k(1.0, 1.84, t / at) : k(1.84, 2.6, (t - at) / m.recovery);
    return { ...CLIP, clip: 'pitch_baseball', clipTime: time, lockXZ: true, hand: t < at ? 'screwdriver' : null, blend: 0.1 };
  }
  if (f.char === 'anderon' && f.mv === 'super') {
    // Mixamo "Talking On A Cell Phone": hand up to the ear, a bit of the talk, then lowers it.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const time = t < 24 ? k(0, 4.2, t / 24) : t < 104 ? k(4.2, 7.6, (t - 24) / 80) : k(8.0, 10.0, (t - 104) / 16); // 8-10 s = 34.5-36.5 s of the original (see tools/optimize SPLICE)
    const pose = { ...CLIP, clip: 'Talking_On_A_Cell_Phone', clipTime: time, lockXZ: true,
      hand: t >= 4 && t < 115 ? 'phone' : null, blend: 0.12 };
    // The source animation jumps to the end of the phone call at 8 seconds.
    if (t < 104) return pose;
    return enterClip(pose, t, 104, sf => specialPose({ ...f, sf }, m));
  }
  if (f.char === 'hotmonster' && f.mv === 'special') {
    // Wind up with the bag behind, then throw it overhand.
    const W = withP(STANCE, { rh: [-0.13, 0.21, -0.18], lh: [0, 0.03, 0.08],
      spine: [-0.2, -0.42, 0.12], hip: [0, -0.05, -0.05], hipRot: [0, -0.24, 0] });
    const S = withP(STANCE, { rh: [-0.06, 0.18, 0.35], lh: [-0.05, -0.01, 0.03],
      spine: [0.31, 0.46, -0.08], hip: [0, -0.03, 0.08], hipRot: [0, 0.26, 0] });
    const follow = withP(S, { rh: [0, -0.17, -0.09], spine: [0.09, 0.12, 0] });
    const at = m.projectile.at;
    const wind = at * 0.7;
    if (t < wind) return { ...mixPose(STANCE, W, ease(t / wind)), hand: 'racao', alpha: 0.6 };
    if (t < at) return { ...mixPose(W, S, ease((t - wind) / (at - wind))), hand: 'racao', alpha: 0.7 };
    const recovery = clamp01((t - at) / m.recovery);
    const pose = recovery < 0.24
      ? mixPose(S, follow, ease(recovery / 0.24))
      : mixPose(follow, STANCE, ease((recovery - 0.24) / 0.76));
    return { ...pose, alpha: 0.4 };
  }
  if (f.char === 'hotmonster' && f.mv === 'super') {
    // Mixamo "Standing 2H Magic Attack": both arms up calling the rain (0.85-1.0 s, held while
    // the bags fall), then both hands thrown at the opponent (1.4 s) and back to the guard.
    const k = (a, b, x) => a + (b - a) * clamp01(x);
    const time = t < 20 ? k(0.3, 0.85, t / 20) : t < 42 ? k(0.85, 1.0, (t - 20) / 22) : t < 54 ? k(1.0, 1.4, (t - 42) / 12) : k(1.4, 2.1, (t - 54) / 16);
    return { ...CLIP, clip: 'Magic_Attack_2H', clipTime: time, lockXZ: true, blend: 0.1 };
  }
  if (f.char === 'flash' && f.mv === 'special') {
    // Shoulder dash: the run clip at double speed, leaning in.
    return { ...CLIP, clip: 'run', clipTime: ((t / 60) * 2) % 1.25, spine: [0.3, -0.3, 0], alpha: 0.6 };
  }
  if (f.char === 'trump' && f.mv === 'special') return attackPose(f, m, 0); // TARIFAÇO
  if (f.char === 'lula' && f.mv === 'special') return attackPose(f, m, 0); // PICANHA
  if (f.char === 'lula' && f.mv === 'super') {
    // FAZ O L!: the gesture made in Blender (tools/blender/faz_o_l.py): winds up and raises the right
    // hand making the L by the face (the wave bursts on the first active frame). He turns to the
    // camera to show it, and back to the fight at the end.
    const P = attackPose(f, m, 0);
    const S = m.startup, hold = S + m.active + 30, end = S + m.active + m.recovery;
    const e = t < S ? ease(clamp01(t / S)) : t < hold ? 1 : 1 - ease(clamp01((t - hold) / Math.max(1, end - hold)));
    P.clipYaw = -f.facing * 0.86 * e;
    return P;
  }

  // VOCÊ ESTÁ DEMITIDO!: his own laugh clip, where he points straight at the opponent (the blast
  // leaves on the first active frame), then keeps laughing at them.
  if (f.char === 'trump' && f.mv === 'super') return attackPose(f, m, 0);
  if (f.char === 'flash' && f.mv === 'super') {
    // Drink the GARRA can: lift to mouth, head back, gulp, then crush and flex.
    const LIFT = withP(STANCE, { rh: [-0.08, 0.17, 0.08], head: [-0.2, 0, 0] });
    const DRINK = withP(STANCE, { rh: [-0.09, 0.24, 0.06], head: [-0.6, 0, 0], spine: [-0.2, 0, 0], hip: [0, -0.02, 0] });
    const FLEX = withP(STANCE, { lh: [0.12, 0.22, 0.0], rh: [-0.12, 0.22, 0.0], spine: [-0.1, 0, 0], hip: [0, -0.1, 0], head: [-0.2, 0, 0] });
    if (t < 12) return { ...mixPose(STANCE, LIFT, ease(t / 12)), hand: 'can', alpha: 0.5 };
    if (t < 38) {
      const sip = ease(clamp01((t - 12) / 8));
      return { ...mixPose(LIFT, DRINK, sip), hand: 'can', sip, alpha: 0.5 };
    }
    const lower = ease(clamp01((t - 38) / 10));
    return { ...mixPose(DRINK, FLEX, lower), hand: t < 46 ? 'can' : null, sip: 1 - lower, alpha: 0.5 };
  }
  return STANCE;
}

// Fighting stance of each fighter: [clip, loop length (s), speed, keep hips on the spot]. A fighter
// not listed gets DEFAULT_IDLE (Mixamo, closed fists). The old box_01 stance (made for Hotmonster's
// own model) has open, flat hands that twist at the wrist on the other models: not used as a stance.
// Or { clip, from, to, period }: sways back and forth inside one part of a clip (a guard clip that
// also throws a punch somewhere: only its guard part is used), one round trip every `period` s.
const IDLES = {
  hotmonster: { clip: 'Boxing_Guard_A', from: 0.85, to: 1.65, period: 1.9 }, // Mixamo "Boxing", guard part
  flash: ['Bouncing_Fight_Idle', 2.95],
  hgl: ['Fight_Idle_2', 7.43], // Mixamo "Fight Idle" (wide stance, arms circling)
  anderon: { clip: 'Boxing_Guard_B', from: 0.85, to: 2.0, period: 2.4 }, // Mixamo "Boxing", guard part
  genildo: ['Fight_Idle', 2.36], // Mixamo "Fight Idle": a firm guard
  davidson: ['Capoeira', 3.4, 1, true], // the ginga sways sideways: keep the body on its spot
  trump: ['Fight_Idle', 2.36],
  lula: ['Fight_Idle', 2.36, 0.85], // Mixamo "Fight Idle", a little slower (heavy)
  hallsmonster: { clip: 'Boxing_Guard_A', from: 0.85, to: 1.65, period: 2.1 }, // Mixamo "Boxing", guard part
  gustavo: ['Bouncing_Fight_Idle', 2.95, 0.9], // light on his feet, like a footballer
  arthur: ['Bouncing_Fight_Idle', 2.95, 1.05], // a kid: bouncier still
  kazaa: ['KZ_Fight_Idle', 2.36], // his own Mixamo "Fight Idle" (sent by the player)
  // A capoeira ginga (not Davidson's): only its upright part (the rest dives low, like a duck).
  jorge: { clip: 'Ginga_Variation_2', from: 1.6, to: 2.4, period: 1.8 },
};
// The stances used before (kept in the game files so switching back is one line).
export const PREVIOUS_IDLES = {
  hotmonster: ['Boxing_2', 2.18],
  hgl: ['Bouncing_Fight_Idle', 2.95, 0.9],
  anderon: ['Idle', 3.55, 0.9],
  genildo: ['MA_Muay_Thai_Guard_Stance', 9.9, 1, true],
};
const DEFAULT_IDLE = ['Fight_Idle', 2.36];
const FIST_IDLES = new Set(['hgl']); // Mixamo "Fight Idle 2" circles with open hands
function idlePose(idle, T) {
  if (Array.isArray(idle)) return { ...CLIP, clip: idle[0], clipTime: (T * (idle[2] || 1)) % idle[1], lockXZ: !!idle[3] };
  const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * T) / idle.period); // eases at both ends
  return { ...CLIP, clip: idle.clip, clipTime: idle.from + (idle.to - idle.from) * k, lockXZ: true };
}

export const STAND_TIME = 0.28; // seconds the stand-up from a crouch takes
function standPose(t) {
  return { ...KNEEL, clip: 'Crouch_To_Stand', clipTime: 0.6 + 0.65 * clamp01(t / STAND_TIME), blend: 0.06, key: 'stand' };
}

// Shoulder throw (Mixamo "Shoulder Throw Aggressor / Victim", a paired animation): both clips
// share one space, so both characters are drawn at the thrower's spot and facing.
const THROW_GRAB = 1.9;    // clip time of the grab
const THROW_ROT = Math.PI / 2;
const THROWER = { ...CLIP, clip: 'Shoulder_Throw_Aggressor', anchorClip: 'Shoulder_Throw_Aggressor', anchorAt: THROW_GRAB, clipRot: THROW_ROT, blend: 0.06 };
const THROWN = { ...CLIP, clip: 'Shoulder_Throw_Victim', anchorClip: 'Shoulder_Throw_Aggressor', anchorAt: THROW_GRAB, clipRot: THROW_ROT };
// Sim frame of the throw -> clip time: reach 1.5 -> 1.9 s, then 1.6x speed (slam at 3.5 s).
function throwClipTime(sf, m) {
  if (sf < m.startup) {
    // Ease the wrist into the grip, matching the paired clip at contact.
    const progress = sf / m.startup;
    return lerp(1.5, THROW_GRAB, progress + 0.6 * Math.max(0, progress - 0.4) ** 2 * (1 - progress));
  }
  return THROW_GRAB + ((sf - m.startup) / 60) * 1.6;
}

// Each fighter's own AGARRÃO (single clips, see moves.js): the thrower's clip and its times
// (reach: while reaching; hit: at the slam or strike; end: at the end of the move; stand: gets
// up from the floor afterwards) and the opponent's reaction while held (held: [clip, from, to],
// pulse: doubles over again at each blow; fall: frames before the slam they start falling).
const GRABS = {
  flash: { clip: 'MA_Wrestling_Single_Leg_Takedown', reach: [0.6, 0.95], hit: 2.1, end: 3.4, held: ['hit_to_body_02', 0.15, 0.7], fall: 24 },
  genildo: { clip: KJU, reach: [0.6, 1.04], hit: 3.58, end: 4.15, held: ['hit_to_stomach', 0.1, 0.4], pulse: true },
  anderon: { clip: 'MA_Wrestling_Double_Leg_Takedown', reach: [0.3, 0.55], hit: 0.95, end: 0.95, stand: true, held: ['hit_to_body_02', 0.15, 0.45], fall: 26 },
  hgl: { clip: 'Illegal_Headbutt', reach: [0.2, 0.55], hit: 0.88, end: 1.45, held: ['hit_to_body_01', 0.1, 0.35] },
  davidson: { clip: 'MA_Judo_Hip_Throw', reach: [0.6, 1.0], hit: 2.4, end: 3.3, held: ['hit_to_body_02', 0.15, 0.7], fall: 30 },
};
function grabberPose(f, m, G) {
  const t = m.throw, k = f.sf - m.startup;
  let time;
  if (k < 0) time = lerp(G.reach[0], G.reach[1], f.sf / m.startup);
  else if (!f.grab) time = lerp(G.reach[1], G.reach[0], clamp01(k / m.recovery)); // whiffed
  else if (k < t.land) time = lerp(G.reach[1], G.hit, k / t.land);
  else {
    const r = clamp01((k - t.land) / t.after);
    // Back up from the floor after a takedown.
    if (G.stand && r > 0.35) {
      const start = m.startup + t.land + Math.floor(t.after * 0.35) + 1;
      const pose = { ...KNEEL, clip: 'Crouch_To_Stand', clipTime: 0.6 + 0.65 * ease((r - 0.35) / 0.65),
        blend: 0.12, key: 'grabstand' };
      return enterClip(pose, f.sf, start, sf => grabberPose({ ...f, sf }, m, G));
    }
    time = lerp(G.hit, G.end, r);
  }
  return { ...CLIP, clip: G.clip, clipTime: time, lockXZ: true, blend: 0.06 };
}
function grabbedPose(f, o) {
  const m = CHARACTERS[o.char].moves.throw, t = m.throw, G = GRABS[o.char];
  const k = Math.max(0, o.sf - m.startup);
  if (G.fall && k >= t.land - G.fall) {
    // Thrown down: the knockdown fall, landing on the slam (then the game's 'down' takes over).
    return { ...CLIP, clip: 'fall', clipTime: lerp(0.3, 1.7, clamp01((k - (t.land - G.fall)) / G.fall)), blend: 0.08, key: 'thrown:fall' };
  }
  const [clip, a, b] = G.held;
  if (G.pulse && t.hits) {
    const last = t.hits.map(([at]) => at).filter((at) => at <= k).pop();
    if (last != null) return { ...CLIP, clip, clipTime: Math.min(b + 0.4, a + (k - last) / 40), blend: 0.04, key: 'thrown:' + last };
  }
  return { ...CLIP, clip, clipTime: lerp(a, b, clamp01(k / t.land)), blend: 0.08 };
}

// The knock-out blow (Mixamo "Knocked Out"): the head snaps back at KO_IMPACT, the body staggers,
// tips over backwards and hits the floor at KO_FLOOR, then lies still until KO_LIE_END. While the
// game throws the body through the air, the clip runs so its fall lands on the frame the body
// touches the ground.
const KO_IMPACT = 1.2, KO_FLOOR = 2.2, KO_LIE_END = 4.85;
function koFallPose(f) {
  const g = CHARACTERS[f.char].gravity;
  const vy = f.vy, y = Math.max(0, f.y);
  const left = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * y))) / g; // frames until landing
  const k = clamp01(f.sf / Math.max(1, f.sf + left));
  return { ...CLIP, clip: 'Knocked_Out', clipTime: lerp(KO_IMPACT, KO_FLOOR, k), lockXZ: true, key: 'kofall', blend: 0.06 };
}

// A fall clip played so its landing (clip time `floor`) comes on the frame the body touches
// the ground (as koFallPose).
const SWEEP_FLOOR = 1.45, BACK_FLOOR = 1.3;
// Mixamo "Knocked Down": rocked by the blow at KD_IMPACT, thrown on the back at KD_FLOOR, then
// rolls over onto the stomach by KD_END (where "Getting Up" starts).
const KD_IMPACT = 0.45, KD_FLOOR = 1.15, KD_END = 2.75;
function fallSync(f, clip, from, floor) {
  const g = CHARACTERS[f.char].gravity;
  const vy = f.vy, y = Math.max(0, f.y);
  const left = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * y))) / g;
  const k = clamp01(f.sf / Math.max(1, f.sf + left));
  return { ...CLIP, clip, clipTime: lerp(from, floor, k), lockXZ: true, blend: 0.06 };
}

// PROVOCAR (Mixamo taunts, the Motifect "come here" and Rokoko mocap): [clip, from, to, pose extras]
// played over the move.
const TAUNTS = {
  trump: ['MO_taunt_come_here', 0.2, 3.6], hallsmonster: ['MO_taunt_come_here', 0.2, 3.6],
  flash: ['MO_taunt_mock_bow', 0.3, 3.0],
  // Genildo, the military policeman, salutes (Mixamo "Salute").
  genildo: ['Salute', 0.3, 2.0, { camYaw: 0.5 }],
  anderon: ['MO_point_at_opponent', 0.2, 2.6], hgl: ['Taunt_Arms_Back', 0.1, 3.1], davidson: ['Taunt_Arms_Back', 0.1, 3.1], lula: ['Taunt_Arms_Back', 0.1, 3.1],
  arthur: ['Taunt_Arms_Back', 0.1, 3.1], kazaa: ['MO_point_at_opponent', 0.2, 2.6],
  jorge: ['MO_cheer_arms_raised', 0.2, 3.0], // arms up to the crowd, like at a show
  // Rokoko mocap (free Mocap Packs on Gumroad, RK_*): a front double biceps, and the referee's red
  // card (the yellow one at the start of the clip is left out).
  // camYaw: turned that much (radians) towards the camera, so the front pose and the card show.
  hotmonster: ['RK_Biceps_Pose', 2.1, 4.4, { camYaw: 1.25 }], gustavo: ['RK_Yellow_And_Red_Card', 2.4, 4.6, { hand: 'cartao', camYaw: 0.7 }],
};

// Emotes from the Motifect "Emotes & Social" pack (MO_*): [clip, duration s, loop]. A loop
// repeats; otherwise the clip plays once and holds its last pose.
const MO = {
  comeHere: ['MO_taunt_come_here', 4.97], armsCrossed: ['MO_arms_crossed_defiant', 9.97],
  cheer: ['MO_cheer_arms_raised', 5.97, true], joy: ['MO_jump_for_joy', 5.97, true], fistPump: ['MO_fist_pump_victory', 4.97, true],
  slump: ['MO_slump_defeated', 5.97], stomp: ['MO_stomp_frustrated', 3.97], facepalm: ['MO_facepalm', 4.97],
};
// Before the fight (fighters not listed keep their own: Hotmonster's anger, Genildo's pistol...).
// KaZaA: his own entrance (Mixamo, sent by the player).
const INTROS = { lula: MO.comeHere, hallsmonster: MO.armsCrossed, arthur: MO.comeHere, kazaa: ['KZ_Entry', 10.37] };
// Winning (others keep their own dance, smoke, phone call, song or laugh).
const WINS = { flash: MO.joy, lula: MO.cheer, hallsmonster: MO.fistPump, kazaa: MO.fistPump };
// Losing on time.
const LOSES = {
  hotmonster: MO.stomp, trump: MO.stomp, genildo: MO.slump, hgl: MO.slump, davidson: MO.slump, lula: MO.slump,
  anderon: MO.facepalm, hallsmonster: MO.facepalm, gustavo: MO.stomp, arthur: MO.stomp, kazaa: MO.facepalm, jorge: MO.slump,
};
// Rokoko mocap (long takes, RK_*): played from `from`, then back and forth between `loopFrom`
// and `to` (a curl or a cheer played backwards still reads fine, and nothing jumps). camYaw turns
// the fighter that much (radians) towards the camera.
function mocapPose(f, clip, secs, from, to, loopFrom, camYaw = 0, extra = {}) {
  const t = from + secs, len = to - loopFrom;
  let ct = t;
  if (t > to) { const k = ((t - to) / len) % 2; ct = k < 1 ? to - k * len : loopFrom + (k - 1) * len; }
  return { ...CLIP, clip, clipTime: ct, lockXZ: true, clipYaw: -f.facing * camYaw, ...extra };
}
function emotePose([clip, dur, loop], secs) {
  return { ...CLIP, clip, clipTime: loop ? secs % (dur - 0.05) : Math.min(dur - 0.05, secs), lockXZ: true };
}

function idleTime(T) {
  // Sway through the boxing stance part of box_01 (no punches between 1.0 and 2.2 s),
  // easing at both ends instead of bouncing.
  return 1.6 + 0.6 * Math.sin(T * Math.PI / 1.3);
}

// How long (seconds) the previous pose takes to blend into each state.
const CANCEL_BLEND = 0.085;
const BLEND = {
  idle: 0.16, walk: 0.12, crouch: 0.09, jumpsquat: 0.05, air: 0.09, land: 0.06, attack: 0.05,
  block: 0.05, hit: 0.035, fall: 0.07, down: 0.15, rise: 0.1, ko: 0.06, win: 0.3, lose: 0.3, thrown: 0.06,
};

export function poseFor(f, g, T) {
  const p = rawPose(f, g, T);
  let key = f.st;
  if (f.st === 'attack') key += ':' + f.mv + f.chain;
  else if (f.st === 'hit') key += ':' + f.hitKind + f.hitRank;
  else if (f.st === 'walk' || f.st === 'crouch') key += f.guard ? ':g' : '';
  else if (f.st === 'idle' && g && g.phase === 'intro') key = 'intro';
  // Getting up from the intro push-ups takes a moment longer.
  const blend = f.st === 'idle' && g && g.phase === 'fight' && g.phaseF < 30 ? 0.35 : BLEND[f.st];
  // One attack cancelled into another (combos): a slightly longer blend, so the limb that
  // was striking (a kicking leg up in the air) comes back instead of teleporting.
  const cancelBlend = f.st === 'attack' ? CANCEL_BLEND : 0;
  return { ...p, key: p.key || key, blend: p.blend ?? blend ?? 0.1, cancelBlend, t: f.sf };
}

function rawPose(f, g, T) {
  const t = f.sf;
  switch (f.st) {
    case 'idle': case 'jumpsquat': case 'land': {
      // Mixamo "Jumping": knees bend before take-off (0.25-0.5 s) and on landing (1.1-1.5 s).
      // Only the end of the knee bend fits in the 3 frames of the jump start (the whole bend
      // played 5x too fast and flung the arms).
      if (f.st === 'jumpsquat') return { ...CLIP, clip: 'Jumping', clipTime: 0.4 + clamp01(t / 3) * 0.12, blend: 0.07 };
      if (f.st === 'land') return { ...CLIP, clip: 'Jumping', clipTime: 1.1 + clamp01(t / 8) * 0.45 };
      // Before the fight starts each character shows off.
      if (g && g.phase === 'intro') {
        const secs = g.phaseF / 60;
        if (f.char === 'hotmonster') return { ...CLIP, clip: 'angry_01', clipTime: Math.min(3.4, secs * 1.7) };
        // Genildo warms up with jumping jacks, like at the police academy (Rokoko mocap).
        if (f.char === 'genildo') return mocapPose(f, 'RK_Jumping_Jacks', secs * 1.1, 4.0, 6.2, 4.0, 0.9);
        // Gustavo stretches before the game, an arm across the chest (Rokoko mocap).
        if (f.char === 'gustavo') return mocapPose(f, 'RK_Stretching_01', secs, 3.0, 5.0, 3.6, 0.7);
        // Davidson does the capoeira ginga.
        if (f.char === 'davidson') return { ...CLIP, clip: 'Capoeira', clipTime: (secs * 1.1) % 3.4, lockXZ: true };
        // HGL shows off his screwdriver.
        if (f.char === 'hgl') return { ...CLIP, clip: 'box_01', clipTime: idleTime(T), hand: 'screwdriver' };
        // Trump waits with his arms folded (his model's own "fold_arms").
        if (f.char === 'trump') return { ...CLIP, clip: 'fold_arms', clipTime: TRUMP_FOLD[0] + (secs % (TRUMP_FOLD[1] - TRUMP_FOLD[0])), lockXZ: true };
        // Anderson takes a call before the fight, phone at the ear (the clip of his super, Mixamo
        // "Talking On A Cell Phone"). The Rokoko shadow boxing twisted his broad shoulders.
        if (f.char === 'anderon') {
          const time = secs < 0.5 ? (4.2 * secs) / 0.5 : Math.min(7.6, 4.2 + (secs - 0.5) * 1.5);
          return { ...CLIP, clip: 'Talking_On_A_Cell_Phone', clipTime: time, lockXZ: true, hand: secs >= 0.07 ? 'phone' : null };
        }
        // Jorge arrives playing a riff on his guitar.
        if (f.char === 'jorge') return { ...CLIP, clip: 'Guitar_Playing', clipTime: 0.2 + (secs % 4.5), lockXZ: true, hand: 'guitarra' };
        const intro = INTROS[f.char];
        if (intro) return emotePose(intro, secs);
        // Flash shows off with push-ups, then springs up into his stance.
        return { ...CLIP, clip: 'press-up', clipTime: Math.min(1.9, secs * 1.15) };
      }
      // Getting up from a crouch: Mixamo "Crouch To Stand" (the rising part), guard kept up.
      if (f.standT != null && f.standT < STAND_TIME) return standPose(f.standT);
      const idle = IDLES[f.char];
      // Stances whose clip keeps the hands open get closed fists.
      if (idle) return FIST_IDLES.has(f.char) ? { ...idlePose(idle, T), fists: true } : idlePose(idle, T);
      return idlePose(DEFAULT_IDLE, T);
    }
    case 'walk': {
      if (f.standT != null && f.standT < STAND_TIME) return standPose(f.standT);
      // Walking back (holding back): Mixamo "Step Backward", the guard up, one cycle = 0.60 m.
      if (f.hist && f.hist[f.hist.length - 1] === 4) {
        const b = (-(f.x / 1000) * f.facing) / 0.6;
        return { ...CLIP, clip: 'Step_Backward', clipTime: (b - Math.floor(b)) * 0.79 };
      }
      // Mixamo "Short Step Forward", looped in place and driven by the distance walked
      // (one cycle = 0.56 m), so the feet stay planted.
      const u = ((f.x / 1000) * f.facing) / 0.56;
      return { ...CLIP, clip: 'Short_Step_Forward', clipTime: (u - Math.floor(u)) * 0.99 };
    }
    case 'crouch':
      return { ...(f.guard ? KNEEL_GUARD : KNEEL), clipTime: kneelTime(T) };
    case 'air': {
      // Mixamo "Jumping" airborne part (0.55-1.05 s) following the real jump arc, with the
      // clip's own height taken out. Forward jumps add a cartoon somersault (angle from
      // view.js, so it carries on smoothly into an air attack).
      return { ...CLIP, clip: 'Jumping', clipTime: jumpTime(f), ...AIRCLIP, body: flipBody(f) };
    }
    case 'thrown': {
      const o = g?.f[1 - f.id];
      if (o && o.mv === 'throw' && GRABS[o.char]) return grabbedPose(f, o);
      // Shoulder throw: played on the thrower's spot and timeline (see view.js), with the
      // paired victim clip.
      const at = o && o.mv === 'throw' ? throwClipTime(o.sf, CHARACTERS[o.char].moves.throw) : THROW_GRAB;
      return { ...THROWN, clipTime: at, blend: 0.06 };
    }
    case 'attack': {
      const m = CHARACTERS[f.char].moves[f.mv];
      if (f.mv === 'throw' && GRABS[f.char]) return grabberPose(f, m, GRABS[f.char]);
      if (f.mv === 'throw') {
        const t = throwClipTime(f.sf, m);
        // Reaching (before the grab) stays on the spot; after it, the paired clip.
        if (f.sf < m.startup || !f.grab) return { ...CLIP, clip: 'Shoulder_Throw_Aggressor', clipTime: Math.min(t, 2.0), lockXZ: true, clipRot: THROW_ROT, blend: 0.06 };
        return { ...THROWER, clipTime: t };
      }
      if (f.mv === 'special' || f.mv === 'super') return specialPose(f, m);
      if (f.mv === 'max') return maxPose(f, m);
      // CORRIDINHA: the run clip, fast, leaning in (the game moves the fighter).
      if (f.mv === 'run') return { ...CLIP, clip: 'run', clipTime: 0.15 + ((t / 60) * 2.2) % 1.1, spine: [0.22, -0.12, 0], blend: 0.08, key: 'run' };
      if (f.mv === 'taunt') {
        const [clip, a, b, extra = {}] = TAUNTS[f.char] || TAUNTS.flash;
        const { camYaw = 0, ...rest } = extra;
        const e = ease(clamp01(t / 12)) * (1 - ease(clamp01((t - m.startup + 12) / 12)));
        return { ...CLIP, clip, clipTime: a + (b - a) * clamp01(t / m.startup), lockXZ: true, blend: 0.12,
          clipYaw: -f.facing * camYaw * e, ...rest };
      }
      // STAGE DIVE (Jorge): the front flip turns him round as he lands; turned back to face the
      // opponent (the clip's own facing, measured, taken out).
      // LATERAL (Arthur): the ball in both hands behind his head until it leaves them.
      // P2P: steps back into the glitch, then (after the teleport) the backfist.
      if (f.char === 'kazaa' && f.mv === 'sp4' && f.sf < m.teleport) return { ...CLIP, clip: 'FA_Dodge_B', clipTime: clamp01(f.sf / m.teleport) * 0.45, lockXZ: true, blend: 0.06 };
      if (f.char === 'arthur' && f.mv === 'sp4') {
        const P = attackPose(f, m, T);
        return { ...P, hand: P.clipTime < 6.68 ? 'bola' : null };
      }
      if (f.char === 'jorge' && f.mv === 'sp3') {
        const P = attackPose(f, m, T);
        const ct = P.clipTime;
        const turn = ct <= 1.2 ? 0 : ct >= 1.6 ? 2.11 : lerp(0, 2.11, (ct - 1.2) / 0.4);
        return { ...P, clipYaw: -turn };
      }
      // TIRO BAIXO (Genildo): drops to one knee aiming the pistol (Mixamo "Pistol Stand To
      // Kneel", then "Pistol Kneeling Idle"), leaning in to aim at the feet; the shot jolts him.
      if (f.char === 'genildo' && f.mv === 'sp3') {
        const total = m.startup + m.active + m.recovery, at = m.projectile.at;
        const down = 10, holding = t < total - 6;
        const P = t < down ? { ...CLIP, clip: 'Pistol_Stand_To_Kneel', clipTime: 0.1 + (t / down) * 0.85 }
          : { ...CLIP, clip: 'Pistol_Kneeling_Idle', clipTime: 0.6 + (t - down) / 60 };
        const kick = t >= at ? Math.max(0, 1 - (t - at) / 8) : 0;
        const lean = 0.3 * ease(clamp01(t / down));
        return { ...P, lockXZ: true, spine: [lean - 0.18 * kick, 0, 0], hand: holding ? 'gun' : null, grip: clamp01((total - 1 - t) / 6), key: 'sp3', blend: 0.08 };
      }
      return attackPose(f, m, T);
    }
    case 'block': {
      // Guard broken (DECRETO): the arms knocked open, then back to the guard as the stun ends.
      if (f.gb) return { ...CLIP, clip: 'FA_Block_Break_M', clipTime: 0.05 + clamp01(t / Math.max(1, t + f.stun)) * 0.5, blend: 0.05 };
      if (f.guardLow) return { ...KNEEL_GUARD, clipTime: kneelTime(T) };
      // Mixamo "Center Block": arms snap up and the body rocks back under the impact.
      const k = clamp01(t / Math.max(1, t + f.stun));
      return { ...CLIP, clip: 'Center_Block', clipTime: 0.2 + k * 0.6 };
    }
    case 'hit': {
      // Reaction clip stretched over the hit-stun: head snaps back, or doubles over.
      // A different reaction for each kind of hit: head or body, light or heavy.
      // Mixamo reactions (Head Hit, Stomach Hit, Kidney Hit, Receiving An Uppercut); the heavy
      // body hit alternates between the stomach and the kidneys.
      const k = clamp01(t / Math.max(1, t + f.stun));
      const heavy = f.hitRank >= 2;
      if (f.hitKind !== 'head' && f.hitRank < 3) {
        if (heavy) return f.combo % 2 ? { ...CLIP, clip: 'Big_Kidney_Hit', clipTime: 0.1 + k * 1.35 }
          : { ...CLIP, clip: 'Big_Stomach_Hit', clipTime: 0.1 + k * 1.2 };                // doubles over
        return { ...CLIP, clip: 'Stomach_Hit', clipTime: 0.05 + k * 0.95 };
      }
      if (f.hitRank >= 3) return { ...CLIP, clip: 'Receiving_Big_Uppercut', clipTime: 0.05 + k * 1.9 }; // specials: rocked
      if (heavy) return { ...CLIP, clip: 'Head_Hit_Big', clipTime: 0.05 + k * 1.2 };    // head snaps back
      return { ...CLIP, clip: 'Head_Hit_Light', clipTime: 0.05 + k * 0.75 };
    }
    case 'fall':
      // Knocked out by a super: thrown flying on the back (Mixamo "Flying Back Death").
      if (f.ko && f.hitRank >= 4) return { ...fallSync(f, 'Flying_Back_Death', 0.2, BACK_FLOOR), key: 'kofall' };
      if (f.ko) return koFallPose(f);
      // Swept off the feet (Mixamo "Sweep Fall").
      if (f.hitKind === 'low') return fallSync(f, 'Sweep_Fall', 0.8, SWEEP_FLOOR);
      // Knocked down: thrown on the back (Mixamo "Knocked Down"), landing with the jump.
      return { ...fallSync(f, 'Knocked_Down', KD_IMPACT, KD_FLOOR), key: 'fall' };
    case 'down':
      if (f.hitKind === 'low') return { ...CLIP, clip: 'Sweep_Fall', clipTime: SWEEP_FLOOR + clamp01(t / 40) * 0.9, lockXZ: true };
      // On the back, then rolls onto the stomach, ready for "Getting Up".
      return { ...CLIP, clip: 'Knocked_Down', clipTime: KD_FLOOR + clamp01(t / 40) * (KD_END - KD_FLOOR), lockXZ: true, key: 'fall' };
    case 'ko':
      if (f.hitRank >= 4) return { ...CLIP, clip: 'Flying_Back_Death', clipTime: Math.min(2.95, BACK_FLOOR + t / 60), lockXZ: true, key: 'ko' };
      // Knocked out: lies flat on the back (Mixamo "Knocked Out", after the fall).
      return { ...CLIP, clip: 'Knocked_Out', clipTime: Math.min(KO_LIE_END, KO_FLOOR + t / 60), lockXZ: true, key: 'ko' };
    case 'roll': {
      // LEVANTAR ROLANDO: the roll of Quaternius' UAL "Roll" from the curl on the floor to standing.
      // Rolling back, the body is turned round to roll that way and turns back at the end.
      const k = clamp01(t / ROLL_FRAMES);
      const back = Math.sign(f.vx) !== f.facing;
      const turn = back ? Math.PI * (1 - ease(clamp01((k - 0.7) / 0.3))) : 0;
      return { ...CLIP, clip: 'UAL_Roll', clipTime: 0.35 + k * 0.95, lockXZ: true, hipDy: -0.24, minHip: 0.22, blend: 0.1, clipYaw: turn * f.facing, key: 'roll' };
    }
    case 'rise':
      // After a sweep (on the back): a kip-up (Mixamo "Kip Up"), sped up.
      if (f.hitKind === 'low') return { ...CLIP, clip: 'Kip_Up', clipTime: 0.35 + clamp01(t / 18) * 1.4, lockXZ: true };
      // Mixamo "Getting Up", sped up: rolls onto the hands and springs back to the stance.
      return { ...CLIP, clip: 'Getting_Up', clipTime: 4.2 + clamp01(t / 18) * 1.7 };
    case 'win':
      // Hotmonster pumps dumbbell curls (Rokoko mocap), one arm then the other.
      if (f.char === 'hotmonster') return { ...mocapPose(f, 'RK_Dumbbell_Curl_Rotation', t / 60, 16.0, 20.0, 16.0, 0.9, { hand: 'halteres' }), blend: 0.3 };
      // The footballers celebrate like after a goal (Rokoko mocap): Gustavo with both arms up,
      // Arthur on his knees pointing at the sky (turned to face the camera).
      if (f.char === 'gustavo') return { ...mocapPose(f, 'RK_Goal_Celebration_02', t / 60, 0.3, 3.3, 1.2, 0.6), blend: 0.3 };
      if (f.char === 'arthur') return { ...mocapPose(f, 'RK_Goal_Celebration_01', t / 60, 0.3, 3.2, 1.6, -2.0), blend: 0.3 };
      // Genildo celebrates with a b-boy uprock (Mixamo "Bboy Uprock", looped).
      if (f.char === 'genildo') return { ...CLIP, clip: 'Bboy_Uprock', clipTime: (t / 60) % 2.25, blend: 0.3 };
      // Davidson celebrates with a relaxed smoke.
      if (f.char === 'davidson') {
        const ct = 3.5 + ((t / 60) % 5);
        return { ...CLIP, clip: 'Smoking', clipTime: ct, hand: 'joint', smoke: ct < 4.3 || (ct >= 6 && ct < 7.7) ? 'drag' : 'blow', blend: 0.3 };
      }
      // HGL sings his victory (animation from his model).
      if (f.char === 'hgl') return { ...CLIP, clip: 'sing_02', clipTime: (t / 60) % 15, blend: 0.3 };
      // Trump laughs at the loser (his model's own "laugh_01").
      if (f.char === 'trump') return { ...CLIP, clip: 'laugh_01', clipTime: TRUMP_LAUGH[0] + ((t / 60) % (TRUMP_LAUGH[1] - TRUMP_LAUGH[0])), lockXZ: true, blend: 0.3 };
      // Anderson calls home to tell about the win.
      if (f.char === 'anderon') return { ...CLIP, clip: 'make_a_call_02', clipTime: 3.6 + Math.min(11, t / 60), blend: 0.3 };
      // Jorge: a capoeira cartwheel (Mixamo "Au To Role"), then arms up to the crowd.
      if (f.char === 'jorge') return t / 60 < 3.9 ? { ...CLIP, clip: 'Au_To_Role', clipTime: t / 60, lockXZ: true, blend: 0.3 } : { ...emotePose(MO.cheer, t / 60 - 3.9), blend: 0.3 };
      if (WINS[f.char]) return { ...emotePose(WINS[f.char], t / 60), blend: 0.3 };
      return { ...CLIP, clip: 'dance_03', clipTime: (t / 60) % 12.7 };
    case 'lose':
      // Lost on time (or standing when the round ended): each fighter takes it his own way.
      if (LOSES[f.char]) return { ...emotePose(LOSES[f.char], t / 60), blend: 0.3 };
      if (f.char !== 'flash') return { ...CLIP, clip: 'defeat_03', clipTime: Math.min(5.5, t / 60) };
      return { ...CLIP, clip: 'defeat_02', clipTime: (t / 60) % 8.4 };
    default:
      return STANCE;
  }
}





// Same variant order as attackPose, for the standalone pose inspector.
export function variantCount(id, mv) {
  const set = CLIP_ATTACKS[id] || CLIP_ATTACKS.flash;
  const key = mv === 'nhp' && !set.nhp ? 'hp' : mv;
  return Math.max(1, ['', '2', '3', '4'].filter(s => set[key+s]).length);
}
