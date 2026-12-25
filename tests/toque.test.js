import test from 'node:test';
import assert from 'node:assert/strict';
import { backOff } from '../src/render/recuo.js';
import { CHARACTERS } from '../src/sim/moves.js';

const pair = (char, mv, gap, sf = 1) => [{ char, mv, st: 'attack', sf, x: 0, y: 0, facing: 1 }, { x: gap, y: 0 }];

test('drawn back-off: grows smoothly, only as far as the missing room, and only up close', () => {
  for (const char of Object.keys(CHARACTERS)) for (const mv of Object.keys(CHARACTERS[char].moves)) {
    const [f, o] = pair(char, mv, 560);
    let b = 0;
    for (let i = 0; i < 20; i++) { const n = backOff(f, o, b, 1 / 60); assert.ok(Math.abs(n - b) <= 71, `${char}.${mv}`); b = n; }
    assert.ok(b >= 0 && b <= 520, `${char}.${mv}: ${b}`);
    const [f2, o2] = pair(char, mv, 2000);
    assert.equal(backOff(f2, o2, 0, 1 / 60), 0, `${char}.${mv} far away`);
  }
  const [f, o] = pair('hotmonster', 'hk', 560);
  assert.ok(backOff(f, o, 0, 1 / 60) > 0);
});

test('drawn back-off: goes back to the sim position after the blow', () => {
  let b = 400;
  for (let i = 0; i < 30; i++) b = backOff({ st: 'idle', mv: '', x: 0, facing: 1 }, { x: 560, y: 0 }, b, 1 / 60);
  assert.equal(b, 0);
});
