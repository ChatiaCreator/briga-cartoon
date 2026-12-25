// TOQUE: where a blow meets the opponent's body, for drawing only (the sim never sees this).
//  - contactPoint: the spot where the striking hand or foot touches, for the flash and the sparks;
//  - stopAtBody: up close, the arm or leg bends so that the fist or foot stops at the body instead of coming out the back.
// Everything is measured on the screen plane (the camera looks side-on; depth doesn't show).
import * as THREE from 'three';
import { twoBoneIK } from './character.js';
import { CHARACTERS } from '../sim/moves.js';

// Body parts as [bone, bone, radius in metres].
const TRUNK = [['Hips', 'Spine2', 0.15], ['Spine2', 'Head', 0.12], ['LeftUpLeg', 'LeftLeg', 0.09], ['LeftLeg', 'LeftFoot', 0.06],
  ['RightUpLeg', 'RightLeg', 0.09], ['RightLeg', 'RightFoot', 0.06]];
const ARMS = [['LeftArm', 'LeftForeArm', 0.06], ['LeftForeArm', 'LeftHand', 0.05], ['RightArm', 'RightForeArm', 0.06], ['RightForeArm', 'RightHand', 0.05]];
const LIMBS = { LeftHand: ['LeftArm', 'LeftForeArm'], RightHand: ['RightArm', 'RightForeArm'], LeftFoot: ['LeftUpLeg', 'LeftLeg'], RightFoot: ['RightUpLeg', 'RightLeg'] };
const STRIKERS = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm', 'Head'];
const TIP = 0.06;      // the wrist / ankle stops this much before the surface (the fist or foot itself)
const SINK = 0.03;     // how much a blow presses into the body
const STRAIGHT = 0.95;   // a kick keeps this much of its length: a folded leg reads as a short kick
const SHORTEST = 0.65; // an arm never folds to less than this share of its reach
const PULL_IN = 0.12, PULL_OUT = 0.05; // metres per 1/60 s the limb is held back / let go
const EASE_IN = 4, HOLD = 4, EASE_OUT = 10; // frames

const at = (c, n) => c.b[n].getWorldPosition(new THREE.Vector3());

// The side of the body the attacker (looking towards dir) sees at height y, or null when nothing is there.
function front(victim, y, dir, parts) {
  let best = null;
  for (const [a, b, r] of parts) {
    const p = at(victim, a), q = at(victim, b);
    for (let k = 0; k <= 8; k++) {
      const x = p.x + (q.x - p.x) * k / 8, dy = y - (p.y + (q.y - p.y) * k / 8);
      if (Math.abs(dy) >= r) continue;
      const s = x - dir * Math.sqrt(r * r - dy * dy);
      if (best === null || (s - best) * dir < 0) best = s;
    }
  }
  return best;
}

export function contactPoint(attacker, victim, dir, blocked, height = 1) {
  let best = 0, spot = null; // further than this the blow isn't the body's (a wave, a weapon, a thrown thing)
  const parts = blocked ? [...ARMS, ...TRUNK] : TRUNK;
  // The leg that is standing on the floor hits nothing (unless the blow itself is a low one).
  const lf = at(attacker, 'LeftFoot').y, rf = at(attacker, 'RightFoot').y;
  const stands = lf < rf - 0.08 ? 'Left' : rf < lf - 0.08 ? 'Right' : height > 0.5 ? 'both' : '';
  for (const n of STRIKERS) {
    if (/Foot|Leg/.test(n) && (stands === 'both' || (stands && n.startsWith(stands)))) continue;
    const q = at(attacker, n);
    for (const [a, b, r] of parts) {
      const p = at(victim, a), e = at(victim, b), dx = e.x - p.x, dy = e.y - p.y;
      const t = Math.max(0, Math.min(1, ((q.x - p.x) * dx + (q.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
      const cx = p.x + dx * t, cy = p.y + dy * t, gap = Math.max(0, Math.hypot(q.x - cx, q.y - cy) - r);
      // Same distance: the part reaching furthest forward is the one that hits.
      const score = gap - (q.x * dir) * 0.2 + Math.abs(q.y - height) * 0.1;
      if (gap < 0.45 && (spot === null || score < best)) {
        best = score;
        const s = front(victim, q.y, dir, parts);
        spot = new THREE.Vector3(s === null ? cx - dir * r : s, q.y, q.z);
      }
    }
  }
  return spot;
}

// pulls: how far each limb is held back right now ({ LeftHand: metres… }, kept by the view), so it comes and goes smoothly.
export function stopAtBody(attacker, victim, f, o, sf, pulls, dt) {
  const m = f.st === 'attack' && CHARACTERS[f.char].moves[f.mv], dir = f.facing, k = dt * 60;
  const end = m ? m.startup + m.active + HOLD : 0;
  const on = m && m.box && !m.projectile && !m.rain && sf >= m.startup - EASE_IN && sf <= end + EASE_OUT
    && (victim.root.position.x - attacker.root.position.x) * dir > 0;
  if (!on && !Object.values(pulls).some((p) => p > 0)) return;
  const w0 = on ? Math.min(1, (sf - m.startup + EASE_IN) / EASE_IN) * Math.min(1, Math.max(0, (end + EASE_OUT - sf) / EASE_OUT)) : 0;
  const w = w0 * w0 * (3 - 2 * w0);
  const parts = o.st === 'block' ? [...ARMS, ...TRUNK] : TRUNK;
  const low = Math.min(at(attacker, 'LeftFoot').y, at(attacker, 'RightFoot').y);
  const top = at(victim, 'Head').y + 0.05;
  for (const [n, [upper, mid]] of Object.entries(LIMBS)) {
    const q = at(attacker, n), A = at(attacker, upper), B = at(attacker, mid);
    let want = 0;
    // Only limbs reaching forward past the body, and not the foot that is on the floor.
    if (w > 0 && (q.x - A.x) * dir > 0.1 && !(n.endsWith('Foot') && q.y < low + 0.08)) {
      // Above the head it still stops there: otherwise the leg would spring straight the moment it clears it.
      const s = front(victim, Math.min(q.y, top), dir, parts);
      if (s !== null) want = Math.max(0, (q.x - (s - dir * (TIP - SINK))) * dir) * w;
      // Never so much that the hand or foot would end up behind its own shoulder or hip.
      want = Math.min(want, (q.x - A.x) * dir * 0.6);
    }
    const now = pulls[n] || 0;
    let pull = pulls[n] = want > now ? Math.min(want, now + PULL_IN * k) : Math.max(want, now - PULL_OUT * k);
    pull = Math.min(pull, Math.max(0, (q.x - A.x) * dir * 0.6));
    if (pull < 0.002) continue;
    const target = q.clone(), least = n.endsWith('Foot') ? A.distanceTo(q) * STRAIGHT : (A.distanceTo(B) + B.distanceTo(q)) * SHORTEST;
    target.x -= dir * pull;
    if (target.distanceTo(A) < least) target.sub(A).setLength(Math.min(least, q.distanceTo(A))).add(A);
    // Keep bending the way it already bends; a straight limb folds down (elbow) or up (knee).
    const pole = B.clone().sub(A.clone().add(q).multiplyScalar(0.5));
    pole.y += (n.endsWith('Foot') ? 0.1 : -0.1) * Math.max(0, 1 - pole.length() / 0.12);
    const bones = [attacker.b[upper], attacker.b[mid], attacker.b[n]];
    const turn = bones[2].getWorldQuaternion(new THREE.Quaternion());
    twoBoneIK(...bones, target, pole);
    bones[2].quaternion.copy(bones[1].getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn));
    attacker.keepShown?.(bones);
  }
}
