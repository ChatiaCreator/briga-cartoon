// IMPACTO: how each blow feels when it lands. Worked out once from what the move already is (light, heavy,
// knock-down, launcher, special, several blows) and from how heavy the fighter is. Whole numbers only: `stop` is part of the
// simulation; the rest is drawn by view.js, effects.js and scene.js.
//   stop: frames both fighters freeze; ang: where the force goes, in degrees (0 forward, 90 up, -90 down);
//   kick: how far the camera is knocked that way (mm); sparks: how many streaks of light fly out.

// How heavy each fighter hits: [frames added to a strong blow, % of the camera knock].
const PESO = {
  trump: [2, 125], lula: [2, 125], hotmonster: [1, 100], genildo: [1, 105], hallsmonster: [1, 105],
  flash: [-1, 85], arthur: [-1, 85],
};

// Blows whose direction or force the numbers of the move don't tell.
const PROPRIO = {
  hotmonster: { q1: { stop: 15, ang: -80, kick: 190, sparks: 12 }, sp4: { stop: 18, ang: 6, kick: 240, sparks: 16 } },
  genildo: { q1: { ang: 70 }, q2: { ang: -65 } },          // joelhada; coronhada de cima
  hallsmonster: { q2: { ang: -65 } },                      // pirulitão de cima
  jorge: { gt2: { ang: -60 } },                            // guitarra de cima
};

const PARA_CIMA = new Set(['upper', 'chp', 'sp2', 'tc3']);
const PARA_BAIXO = new Set(['over', 'jlp', 'jhp', 'jlk', 'jhk']);

function sentido(id, m) {
  if (m.launch || PARA_CIMA.has(id)) return 75;
  if (m.bounce) return -75;
  if (PARA_BAIXO.has(id)) return id === 'over' ? -65 : -35;
  if (m.rain) return -80;
  if (m.height === 'low') return m.kd ? 12 : -15;
  return m.kd ? 8 : 0;
}

function forca(id, m) {
  // Air blows and launchers keep the old freeze for everyone: air combos are timed on it.
  if (m.air) return m.rank <= 1 ? { stop: 7, kick: 30, sparks: 4 } : { stop: 9, kick: 90, sparks: 8 };
  if (m.rank <= 1) return { stop: m.dmg >= 50 ? 6 : 5, kick: m.dmg >= 50 ? 35 : 25, sparks: 4 };
  if (m.hits || m.rain) return { stop: 7, kick: 60, sparks: 6 };    // one of several blows: keeps the rhythm
  if (m.rank === 4) return m.kd ? { stop: 19, kick: 270, sparks: 18 } : { stop: 9, kick: 90, sparks: 8 };
  if (m.rank === 3) return m.kd || m.launch ? { stop: 15, kick: 200, sparks: 13 } : { stop: 11, kick: 120, sparks: 9 };
  if (m.kd || m.launch) return { stop: 13, kick: 165, sparks: 11 };
  if (id === 'upper') return { stop: 12, kick: 150, sparks: 11 };
  return { stop: 10, kick: 100, sparks: 8 };
}

export function impacto(char, id, m) {
  const [mais, porcento] = PESO[char] || [0, 100];
  const f = forca(id, m);
  const forte = m.rank >= 2 && !m.hits && !m.rain && !m.launch && !m.air;
  return { stop: f.stop + (forte ? mais : 0), ang: sentido(id, m), kick: Math.trunc((f.kick * porcento) / 100), sparks: f.sparks,
    ...PROPRIO[char]?.[id] };
}

// Gives every blow of every fighter its own `feel` (the last one of a series, `finish`, hits like a knock-down).
export function porImpacto(personagens) {
  for (const [char, c] of Object.entries(personagens)) {
    for (const [id, m] of Object.entries(c.moves)) {
      if (!m.dmg || id === 'throw') continue;
      const novo = { ...m, feel: impacto(char, id, m) };
      if (m.finish) novo.finish = { ...m.finish, feel: impacto(char, id, { ...m, hits: null, rain: null, ...m.finish, kd: true }) };
      c.moves[id] = novo;
    }
  }
}
