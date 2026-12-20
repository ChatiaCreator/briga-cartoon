// Keyboard and gamepad → input bitmask (see sim/bits.js).
import { UP, DOWN, LEFT, RIGHT, LP, HP, LK, HK, SUP, EX1, EX2, TAUNT } from './sim/bits.js';

// Physical key positions (event.code), so it works on ABNT and other layouts.
export const KEYMAPS = {
  p1: {
    KeyW: UP, KeyS: DOWN, KeyA: LEFT, KeyD: RIGHT,
    KeyJ: LP, KeyK: HP, KeyU: LK, KeyI: HK, KeyO: SUP, KeyL: LP | HP, KeyH: EX1, KeyY: EX2, KeyT: TAUNT,
  },
  p2: {
    ArrowUp: UP, ArrowDown: DOWN, ArrowLeft: LEFT, ArrowRight: RIGHT,
    Numpad1: LP, Numpad2: HP, Numpad4: LK, Numpad5: HK, Numpad3: SUP, Numpad6: LP | HP, Numpad7: EX1, Numpad8: EX2, Numpad9: TAUNT,
    Comma: LP, Period: HP, KeyM: LK, KeyN: HK, Slash: SUP, Semicolon: EX1, Quote: EX2, KeyB: TAUNT,
  },
};

const down = new Set();
let attached = false;
let blockKeys = true;

export function attachKeyboard() {
  if (attached) return;
  attached = true;
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    down.add(e.code);
    // Stop arrows/space from scrolling the page during a fight.
    if (blockKeys && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
}

export function setBlockKeys(v) { blockKeys = v; }

function readKeys(map) {
  let b = 0;
  for (const code of down) if (map[code]) b |= map[code];
  return b;
}

// ---------- Controllers ----------
// A controller only counts after someone uses it: Windows often lists devices that are not a real
// controller (virtual ones, keyboards, headsets) and they used to take the first player's place.
const inUse = [];          // pad.index of the controllers in use, in the order they were first used
const seen = new Map();    // pad.index → { rest: axes when it showed up, held: buttons, edges: button → time }
const TWIN = 80;           // ms: the same press on two devices is one controller listed twice
let pending = [];          // controllers about to come in: { index, button, at }

function pads() {
  try {
    return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter((p) => p && p.connected !== false);
  } catch { return []; }
}

const axis = (pad, i) => {
  const rest = seen.get(pad.index)?.rest[i] ?? 0;
  return Math.abs(rest) > 0.5 ? 0 : pad.axes[i] || 0; // an axis stuck at one end is not a stick
};

// Called every frame. Returns { joined, left } when a controller came in or was unplugged.
export function scanPads(now = performance.now()) {
  const list = pads();
  let joined = 0, left = 0;
  for (let i = inUse.length - 1; i >= 0; i--) if (!list.some((p) => p.index === inUse[i])) { inUse.splice(i, 1); left++; }
  for (const index of [...seen.keys()]) if (!list.some((p) => p.index === index)) seen.delete(index);
  pending = pending.filter((c) => seen.has(c.index));
  for (const pad of list) {
    if (!seen.has(pad.index)) seen.set(pad.index, { rest: Array.from(pad.axes), held: new Set(), edges: new Map() });
    const s = seen.get(pad.index);
    const held = new Set();
    pad.buttons.forEach((b, i) => { if (b.pressed) held.add(i); });
    // Moving the stick counts as a press too.
    if (Math.abs(axis(pad, 0)) > 0.55 || Math.abs(axis(pad, 1)) > 0.55) held.add('stick');
    for (const b of held) {
      if (s.held.has(b)) continue;
      s.edges.set(b, now);
      if (!inUse.includes(pad.index) && !pending.some((c) => c.index === pad.index)) pending.push({ index: pad.index, button: b, at: now });
    }
    s.held = held;
  }
  pending = pending.filter((c) => {
    const twin = inUse.some((i) => Math.abs((seen.get(i)?.edges.get(c.button) ?? -1e9) - c.at) <= TWIN);
    if (twin) return false;
    if (inUse.length && now - c.at < TWIN) return true; // wait a moment to know
    inUse.push(c.index);
    joined++;
    return false;
  });
  return joined || left ? { joined, left } : null;
}

const padAt = (n) => pads().find((p) => p.index === inUse[n]);

function directions(pad) {
  const btn = (i) => !!pad.buttons[i]?.pressed;
  const ax = axis(pad, 0), ay = axis(pad, 1);
  let b = 0;
  if (btn(12) || ay < -0.55) b |= UP;
  if (btn(13) || ay > 0.55) b |= DOWN;
  if (btn(14) || ax < -0.55) b |= LEFT;
  if (btn(15) || ax > 0.55) b |= RIGHT;
  // Older USB controllers: the d-pad is a single axis with 8 steps (above 1 when released).
  const hat = pad.mapping === 'standard' ? 0 : pad.axes[9] || 0;
  if (hat && hat <= 1.05) b |= [UP, UP | RIGHT, RIGHT, DOWN | RIGHT, DOWN, DOWN | LEFT, LEFT, UP | LEFT][Math.round((hat + 1) * 3.5)] || 0;
  return b;
}

// Standard gamepad mapping.
function readPad(pad) {
  if (!pad) return 0;
  let b = directions(pad);
  const btn = (i) => pad.buttons[i] && pad.buttons[i].pressed;
  if (btn(2)) b |= LP;   // X / Square
  if (btn(3)) b |= HP;   // Y / Triangle
  if (btn(0)) b |= LK;   // A / Cross
  if (btn(1)) b |= HK;   // B / Circle
  if (btn(5)) b |= SUP;      // RB
  if (btn(4)) b |= LP | HP;  // LB: special shortcut
  if (btn(6)) b |= EX1;      // LT: VOADORA
  if (btn(7)) b |= EX2;      // RT: ESTRELA
  if (btn(8)) b |= TAUNT;    // Back / Select: PROVOCAR
  return b;
}

// Any controller in use, for the menus (see padnav.js).
export function readMenuPad() {
  let dirs = 0, a = false, b = false, start = false;
  for (let i = 0; i < inUse.length; i++) {
    const pad = padAt(i);
    if (!pad) continue;
    dirs |= directions(pad);
    a ||= !!pad.buttons[0]?.pressed;
    b ||= !!pad.buttons[1]?.pressed;
    start ||= !!pad.buttons[9]?.pressed;
  }
  const dir = dirs & UP ? 'up' : dirs & DOWN ? 'down' : dirs & LEFT ? 'left' : dirs & RIGHT ? 'right' : '';
  return { dir, a, b, start, any: !!(dir || a || b || start) };
}

// Opposite directions cancel out (keyboard ghosting / pad noise).
function clean(b) {
  if ((b & LEFT) && (b & RIGHT)) b &= ~(LEFT | RIGHT);
  if ((b & UP) && (b & DOWN)) b &= ~UP;
  return b;
}

// ---------- Two players on the same computer: who plays with what ----------
// With one controller, the other player gets the whole keyboard (letters or arrows).
const LAYOUTS = [
  [['letters', 'arrows'], ['arrows', 'letters']],
  [['pad0', 'keys'], ['keys', 'pad0'], ['letters', 'arrows']],
  [['pad0', 'pad1'], ['pad1', 'pad0'], ['pad0', 'keys'], ['keys', 'pad0'], ['letters', 'arrows']],
];
const DEVICE = { letters: '⌨️ Teclado WASD', arrows: '⌨️ Teclado setas', keys: '⌨️ Teclado', pad0: '🎮 Controle 1', pad1: '🎮 Controle 2' };
let choice = 0, choiceFor = 0;

function layout() {
  const n = Math.min(2, inUse.length);
  if (n !== choiceFor) { choiceFor = n; choice = 0; }
  return LAYOUTS[n][choice % LAYOUTS[n].length];
}
export function swapControls() { layout(); choice++; }
export function localDevices() { return layout().map((d) => DEVICE[d]); }

function readDevice(d) {
  if (d === 'letters') return readKeys(KEYMAPS.p1);
  if (d === 'arrows') return readKeys(KEYMAPS.p2);
  if (d === 'keys') return readKeys(KEYMAPS.p1) | readKeys(KEYMAPS.p2);
  return readPad(padAt(d === 'pad0' ? 0 : 1));
}

// mode 'solo': one player using every keyboard key and any controller.
// mode 'p1' / 'p2': two players on the same computer (see LAYOUTS).
export function readInput(mode) {
  if (mode === 'solo') return clean(inUse.reduce((b, _, i) => b | readPad(padAt(i)), readDevice('keys')));
  return clean(readDevice(layout()[mode === 'p1' ? 0 : 1]));
}

// For on-screen touch buttons.
export function setVirtual(code, on) {
  if (on) down.add(code); else down.delete(code);
}
