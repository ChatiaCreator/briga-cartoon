// APOIO: the clips are pinned by the hips, so when the body should move over the standing foot it is the foot that skates.
// Here the whole fighter is drawn shifted by what the standing foot would have slid. Drawing only: the sim never sees it.
import * as THREE from 'three';
import { CHARACTERS } from '../sim/moves.js';

const FAR = 0.25;      // metres: the body never strays more than this from where the sim has it
const FAR_BACK = 0.1;  // and no more than this away from the opponent, or the blow falls short
const LIFTED = 0.06;   // a foot this much above its resting height carries no weight
const LEAK = 0.02;     // share of the shift given back per 1/60 s while standing on a foot
const QUICK = 0.14;   // metres per 1/60 s: a foot moving like this isn't standing
const STEP = 0.035;    // metres per 1/60 s the body moves for the foot at most: a faster foot is taking a step
const BACK = 0.014;    // metres per 1/60 s it comes back otherwise
const FREE = new Set(['throw', 'slide', 'fk', 'clk', 'clp', 'chk', 'max']); // paired clip, a slide on purpose, a jump, crouched on both legs, long runs
const point = new THREE.Vector3();

const steps = (f) => {
  const m = f.st === 'attack' && CHARACTERS[f.char].moves[f.mv];
  return !!m && !m.air && !FREE.has(f.mv) && f.y === 0;
};

// s: kept by the view for each fighter. Call after applyPose, with the root where the sim has the fighter.
export function standOnFoot(c, s, f, dt, frozen) {
  const root = c.root.position, hips = c.b.Hips.getWorldPosition(point).clone();
  s.x ??= 0; s.z ??= 0; s.feet ??= {};
  let sum = 0, dx = 0, dz = 0;
  for (const side of ['Left', 'Right']) {
    const p = (c.b[side + 'ToeBase'] || c.b[side + 'Foot']).getWorldPosition(point);
    const now = [p.x - root.x, p.y - root.y, p.z - root.z], was = s.feet[side];
    s.feet[side] = now;
    if (f.st === 'idle') (s.rest ??= {})[side] = Math.min(s.rest?.[side] ?? 9, now[1]);
    const rest = s.rest?.[side] ?? 0.03;
    if (!was) continue;
    // Weight on this foot: none once it lifts or when it moves fast (a step or a low kick), more the closer it is under the hips.
    const fast = Math.min(1, Math.hypot(now[0] - was[0], now[2] - was[2]) / (QUICK * dt * 60 || 1));
    const load = Math.max(0, 1 - Math.max(0, Math.max(now[1], was[1]) - rest) / LIFTED) * (1 - fast) / (0.02 + (p.x - hips.x) ** 2 + (p.z - hips.z) ** 2);
    sum += load; dx += load * (now[0] - was[0]); dz += load * (now[2] - was[2]);
  }
  const k = dt * 60;
  if (!frozen) {
    if (steps(f) && sum > 0) {
      const slid = Math.hypot(dx, dz) / sum, part = Math.min(1, STEP * k / (slid || 1)) / sum;
      s.x = (s.x - dx * part) * (1 - LEAK * k); s.z = (s.z - dz * part) * (1 - LEAK * k);
      const far = Math.hypot(s.x, s.z);
      if (far > FAR) { s.x *= FAR / far; s.z *= FAR / far; }
      if (s.x * f.facing < -FAR_BACK) s.x = -FAR_BACK * f.facing;
    } else {
      const far = Math.hypot(s.x, s.z), left = Math.max(0, far - BACK * k);
      s.x *= far ? left / far : 0; s.z *= far ? left / far : 0;
    }
  }
  if (!s.x && !s.z) return;
  root.x += s.x; root.z += s.z;
  c.root.updateMatrixWorld(true);
}
