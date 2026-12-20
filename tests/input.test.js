import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { LEFT, RIGHT, UP, LP, LK } from '../src/sim/bits.js';
import { pickNext } from '../src/padnav.js';

let list = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => list } });
const pad = (index, pressed = [], axes = [0, 0, 0, 0], mapping = 'standard') => ({
  index, connected: true, mapping, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
});
let I, now, n = 0;
beforeEach(async () => { list = []; now = 1000; I = await import(`../src/input.js?t=${n++}`); });
const at = (ms, pads) => { now += ms; list = pads; return I.scanPads(now); };

test('um aparelho que não é controle não toma o lugar do controle de verdade', () => {
  const ghost = pad(0, [], [-1, -1, 0, 0], '');
  at(0, [ghost, pad(1)]);
  assert.deepEqual(at(16, [ghost, pad(1, [0])]), { joined: 1, left: 0 });
  at(16, [ghost, pad(1, [15, 2])]);
  assert.equal(I.readInput('solo'), RIGHT | LP);
  assert.equal(I.readInput('p1'), RIGHT | LP);
  assert.equal(I.readInput('p2'), 0);
});

test('um controle: o teclado inteiro fica com o outro jogador, e dá para trocar', () => {
  at(0, [pad(0, [0])]);
  I.setVirtual('KeyD', true);
  at(16, [pad(0, [14])]);
  assert.equal(I.readInput('p1'), LEFT);
  assert.equal(I.readInput('p2'), RIGHT);
  I.swapControls();
  assert.equal(I.readInput('p1'), RIGHT);
  assert.equal(I.readInput('p2'), LEFT);
  I.swapControls();
  I.setVirtual('ArrowLeft', true);
  assert.equal(I.readInput('p1'), RIGHT);
  assert.equal(I.readInput('p2'), LEFT);
});

test('dois controles: um para cada jogador, na ordem em que foram usados', () => {
  at(0, [pad(0), pad(1)]);
  at(16, [pad(0), pad(1, [0])]);
  at(500, [pad(0, [1]), pad(1)]);
  at(100, [pad(0), pad(1)]);
  at(16, [pad(0, [12]), pad(1, [14])]);
  assert.equal(I.readInput('p1'), LEFT);
  assert.equal(I.readInput('p2'), UP);
});

test('o mesmo controle listado duas vezes conta como um só', () => {
  at(0, [pad(0), pad(1)]);
  for (let i = 0; i < 4; i++) {
    at(200, [pad(0, [0]), pad(1)]);
    at(16, [pad(0, [0]), pad(1, [0])]);
    at(100, [pad(0), pad(1, [0])]);
    at(16, [pad(0), pad(1)]);
  }
  assert.deepEqual(I.localDevices(), ['🎮 Controle 1', '⌨️ Teclado']);
});

test('controle desligado sai da lista e o teclado volta a servir aos dois', () => {
  at(0, [pad(0, [0])]);
  assert.deepEqual(at(16, []), { joined: 0, left: 1 });
  assert.equal(I.readInput('solo'), 0);
  assert.deepEqual(I.localDevices(), ['⌨️ Teclado WASD', '⌨️ Teclado setas']);
});

test('direcional de controle USB antigo', () => {
  const axes = (hat) => [0, 0, 0, 0, 0, 0, 0, 0, 0, hat];
  at(0, [pad(0, [0], axes(1.28), '')]);
  at(16, [pad(0, [], axes(1.28), '')]);
  assert.equal(I.readInput('solo'), 0);
  at(16, [pad(0, [0], axes(0.71), '')]);
  assert.equal(I.readInput('solo'), LEFT | LK);
});

test('o destaque do menu vai para o botão mais perto na direção', () => {
  const box = (left, top) => ({ left, top, right: left + 80, bottom: top + 80 });
  const grid = [box(100, 0), box(0, 100), box(100, 100)];
  assert.equal(pickNext(box(0, 0), grid, 'right'), 0);
  assert.equal(pickNext(box(0, 0), grid, 'down'), 1);
  assert.equal(pickNext(box(0, 0), grid, 'left'), -1);
});
