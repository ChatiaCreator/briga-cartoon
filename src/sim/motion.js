// Command-input reading. `hist` holds the last HIST directions (numpad notation, relative
// to facing), newest last.
export const HIST = 24;

// Quarter circle forward: down, (down-forward), forward, finished within ~16 frames.
// Lenient: down-forward alone counts as the down part, and the diagonal can be skipped.
export function qcf(hist) {
  const n = hist.length;
  let i = n - 1;
  const limitFwd = n - 8;
  while (i >= limitFwd && i >= 0 && hist[i] !== 6) i--;
  if (i < limitFwd || i < 0) return false;
  const limitDown = Math.max(0, i - 16);
  for (let j = i - 1; j >= limitDown; j--) {
    if (hist[j] === 2 || hist[j] === 3) return true;
  }
  return false;
}

// Dragon punch: forward, then down to down-forward (→↓↘, or the shortcut →↘), ending within
// ~8 frames and done within ~16. The down part must reach down-forward, so walking forward and
// then crouching is not one.
export function dp(hist) {
  const n = hist.length;
  let i = n - 1;
  const lim = n - 8;
  while (i >= lim && i >= 0 && hist[i] !== 3 && hist[i] !== 2) i--;
  if (i < lim || i < 0) return false;
  let j = i, df = false;
  while (j >= 0 && (hist[j] === 2 || hist[j] === 3 || hist[j] === 1)) { if (hist[j] === 3) df = true; j--; }
  if (!df) return false;
  for (let k = j; k >= Math.max(0, i - 16); k--) {
    if (hist[k] === 6 || hist[k] === 9) return true;
    if (hist[k] !== 5) return false;
  }
  return false;
}

// Quarter circle back: down, (down-back), back (↓↙←), finished within ~16 frames.
export function qcb(hist) {
  const n = hist.length;
  let i = n - 1;
  const limitBack = n - 8;
  while (i >= limitBack && i >= 0 && hist[i] !== 4) i--;
  if (i < limitBack || i < 0) return false;
  const limitDown = Math.max(0, i - 16);
  for (let j = i - 1; j >= limitDown; j--) {
    if (hist[j] === 2 || hist[j] === 1) return true;
  }
  return false;
}

// Double tap back (ESQUIVA): back, released, back again, all within ~14 frames.
export function doubleBack(hist) {
  const n = hist.length;
  if (hist[n - 1] !== 4 || hist[n - 2] === 4) return false;
  let i = n - 2, gap = 0;
  while (i >= 0 && hist[i] === 5 && gap < 10) { i--; gap++; }
  return gap >= 1 && i >= 0 && hist[i] === 4 && n - 1 - i <= 14;
}

// Double tap forward (CORRIDINHA): forward, released, forward again, within ~14 frames.
export function doubleFwd(hist) {
  const n = hist.length;
  if (hist[n - 1] !== 6 || hist[n - 2] === 6) return false;
  let i = n - 2, gap = 0;
  while (i >= 0 && hist[i] === 5 && gap < 10) { i--; gap++; }
  return gap >= 1 && i >= 0 && hist[i] === 6 && n - 1 - i <= 14;
}
