// Menus with a game controller: the stick / d-pad moves a highlight between the buttons of the
// screen, A presses, B goes back and Start pauses the fight (or starts it, on the select screen).
import { scanPads, readMenuPad } from './input.js';

const $ = (id) => document.getElementById(id);
const ITEMS = 'button, select, input, summary, a[href]';
const BACK = '#movesClose, #resumeBtn, #pfClose, #onlineBack, #arcMenu, [data-go="menu"]';
const FIRST = '.card.p1on, #resumeBtn, #rematchBtn, #winRematch, .mbtn, .sbtn.fight';
const REPEAT_FIRST = 380, REPEAT = 130; // ms, holding a direction

const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const usable = (el) => !el.disabled && el.type !== 'hidden' && shown(el);

// The next box in a direction: near ones first, and much better if they are lined up.
export function pickNext(from, boxes, dir) {
  const horizontal = dir === 'left' || dir === 'right';
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  const mid = (b) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
  const [fx, fy] = mid(from);
  let best = -1, score = Infinity;
  boxes.forEach((b, i) => {
    const [x, y] = mid(b);
    const ahead = (horizontal ? x - fx : y - fy) * sign;
    if (ahead < 5) return;
    const gap = horizontal ? Math.max(0, b.top - from.bottom, from.top - b.bottom) : Math.max(0, b.left - from.right, from.left - b.right);
    if (horizontal && gap > 0 && gap > ahead) return; // sideways never jumps to another row far away
    const s = ahead + gap * 3 + Math.abs(horizontal ? y - fy : x - fx) * 0.35;
    if (s < score) { score = s; best = i; }
  });
  return best;
}

// fighting(): a fight is on the screen; onStart(scope): Start was pressed; afterPress(el): returns
// the element to highlight next, if any; onPads({ joined, left }): a controller came or went.
export function createPadNav({ fighting, onStart, afterPress, onPads }) {
  let scope = null, current = null, openedAt = 0, released = false;
  let active = false; // the controller was the last thing used, not the mouse
  let last = { dir: '', a: false, b: false, start: false }, repeatAt = 0;

  function topScope() {
    const dialogs = document.querySelectorAll('dialog[open]');
    if (dialogs.length) return dialogs[dialogs.length - 1];
    for (const id of ['movesPop', 'victory', 'pause']) if (shown($(id))) return $(id);
    if (fighting()) return null;
    return [...document.querySelectorAll('.screen:not(.hidden)')].pop() || null;
  }
  const items = () => [...scope.querySelectorAll(ITEMS)].filter(usable);

  function highlight(el) {
    document.querySelector('.padfocus')?.classList.remove('padfocus');
    current = el || null;
    if (!el) return;
    el.classList.add('padfocus');
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function ensure() {
    if (current && scope.contains(current) && usable(current)) return false;
    const first = [...scope.querySelectorAll(FIRST)].find(usable) || items()[0];
    highlight(first);
    return true;
  }
  function move(dir) {
    if (ensure()) return;
    const list = items().filter((el) => el !== current);
    const i = pickNext(current.getBoundingClientRect(), list.map((el) => el.getBoundingClientRect()), dir);
    if (i >= 0) { highlight(list[i]); return; }
    // Nothing that way: scroll the long texts (moves list, controls).
    const by = dir === 'down' ? 90 : dir === 'up' ? -90 : 0;
    if (by) for (const el of [scope, ...scope.querySelectorAll('.mbox, .panel')]) if (el.scrollHeight > el.clientHeight + 4) el.scrollBy(0, by);
  }
  function press() {
    if (ensure()) return;
    const el = current;
    if (el.tagName === 'SELECT') {
      el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    el.click();
    const next = afterPress(el);
    if (next && usable(next)) highlight(next);
  }

  // The mouse takes over again with a click.
  window.addEventListener('pointerdown', () => { active = false; highlight(null); });

  return {
    update(now) {
      const change = scanPads(now);
      if (change) onPads(change);
      const p = readMenuPad();
      const was = last;
      last = p;
      active ||= p.any;
      if (p.start && !was.start) { onStart(topScope()); return; }
      const top = topScope();
      if (top !== scope) {
        scope = top; openedAt = now; released = false;
        highlight(null);
        if (scope && active) ensure();
      }
      if (!scope) return;
      // Someone still hammering buttons when the screen opens must not press anything by accident.
      if (!p.a && !p.b) released = true;
      const ready = released && now - openedAt > (scope.id === 'victory' || scope.id === 'pause' ? 600 : 200);
      if (p.dir && (p.dir !== was.dir || now >= repeatAt)) {
        repeatAt = now + (p.dir !== was.dir ? REPEAT_FIRST : REPEAT);
        move(p.dir);
      }
      if (!ready) return;
      if (p.a && !was.a) press();
      else if (p.b && !was.b) [...scope.querySelectorAll(BACK)].find(usable)?.click();
    },
  };
}
