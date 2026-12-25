// RECUO: body to body, the attacker is drawn a little further back while winding up, so the blow fits instead of going
// through the opponent. Drawing only: doing it in the sim unbalanced the fighters.
import { CHARACTERS } from '../sim/moves.js';
import { TOQUE } from '../sim/alcance.js';
import { MEIO_CORPO } from '../sim/contato.js';

const INSIDE = 80;       // mm: drawn at least this much inside the distance where the blow touches
const BACK_MAX = 400;    // longest drawn back-off (mm)
const BACK_V = 60, RETURN_V = 18; // mm per 1/60 s, going back and coming back

// How far back (mm) to draw the attacker, following on from `now`. It never asks for more than the missing room, so when
// the blow shoves the opponent away the fighters are already where the sim has them and nothing slides back.
export function backOff(f, o, now, dt) {
  const m = f.st === 'attack' && CHARACTERS[f.char].moves[f.mv], touch = TOQUE[f.char]?.[f.mv];
  const gap = (o.x - f.x) * f.facing;
  let want = 0;
  if (m && touch && !m.air && !m.travel && !m.dash && gap > 0 && o.y < 900 && f.sf <= m.startup + m.active + 4) {
    want = Math.max(0, Math.min(BACK_MAX, Math.min(touch, m.box[2] + MEIO_CORPO) - INSIDE - gap));
  }
  const k = dt * 60;
  return want > now ? Math.min(want, now + BACK_V * k) : Math.max(want, now - RETURN_V * k);
}
