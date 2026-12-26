// CONTATO: a blow only lands where the fist or foot really touches. alcance.js (measured by tools/golpes/contato.mjs) says
// how far from the opponent each move touches; here the hit box is cut to that, and the fighter glides forward during the
// start-up for what is missing (see stepIn in fighter.js), so moves keep about the reach they had. Whole numbers only.
import { TOQUE } from './alcance.js';

export const MEIO_CORPO = 260;      // half the hurt box (see hurtbox in game.js)
const FOLGA = 60;                   // the box reaches this much past the exact touch
const JUSTO = { flash: { over: 30 }, arthur: { tc2: 20 } }; // moves with a smaller FOLGA: the axe kick comes down short facing left
const MENOR = 640;                  // no move reaches less than this (two bodies stand 520 apart)

// Blows that reach with something that isn't the body: waves, sound, shots and weapons held in the hand; or that
// appear next to the opponent by themselves.
const ARMAS = { hallsmonster: ['q1', 'q2', 'super', 'max'], jorge: ['gt1', 'gt2'], genildo: ['q2'], hgl: ['q1', 'q2'] };
export function semContato(char, id, m) {
  return !m.dmg || !m.box || !!m.air || id === 'throw' || !!(m.projectile || m.rain || m.burst || m.wave || m.riff || m.blast || m.glitch || m.shout || m.vanish || m.teleport)
    || !!ARMAS[char]?.includes(id);
}

export function porContato(personagens) {
  for (const [char, c] of Object.entries(personagens)) {
    for (const [id, m] of Object.entries(c.moves)) {
      const toque = TOQUE[char]?.[id];
      if (!toque || semContato(char, id, m)) continue;
      const antes = m.box[2] + MEIO_CORPO, alcance = Math.min(antes, Math.max(MENOR, toque + (JUSTO[char]?.[id] ?? FOLGA)));
      if (alcance >= antes) continue;
      // falta: how much reach the glide has to give back.
      c.moves[id] = { ...m, box: [m.box[0], m.box[1], alcance - MEIO_CORPO, m.box[3]], falta: antes - alcance };
    }
  }
}
