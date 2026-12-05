// Builds the Feira stage (a street market in a small town of the Northeast at sunset) from the
// painting tools/stages_src/feira.png:
//   assets/stages/feira_back.webp   the painting down to the stalls' feet, sides mirrored for wide screens
//   assets/stages/feira_floor.webp  a tile of the cobbled square seen from above (unprojected from the painting)
// Usage: cd tools/optimize && node stage_feira.mjs
//
// As in stage_whitehouse.mjs: the square is read as a floor seen by a camera looking straight
// ahead, vanishing point (CX, HORIZON), focal length F px. A floor point at depth D in front of
// that camera shows up at y = HORIZON + FH / D, x = CX + F * X / D (FH = F * camera height).
// The fight line (z = 0) is the row FIGHT_Y.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'tools/stages_src/feira.png');
const OUT = path.join(ROOT, 'assets/stages');

// Measured on the painting: the far wall's foot (y 458, ~1 m wall = 25 px) and a stall table
// (0.9 m = 95 px, feet at y 525) give a camera ~0.9 m high and the horizon at y 433; the
// cobbles' proportions near the bottom give F ~ 1000 px.
const CX = 1086, HORIZON = 433, F = 1000, FH = 880;
const CUT_Y = 552;      // backdrop bottom: below the baskets and crates of the side stalls
const FIGHT_Y = 610;    // the painted row on the fight line
const ZCAM = FH / (FIGHT_Y - HORIZON);
const zAt = (y) => ZCAM - FH / (y - HORIZON);
// Floor tile (metres, fight line z = 0): keep TILE in src/render/feira.js in step.
const TILE_X = [-1.4, 1.4], TILE_Z = [-1.8, 1.2], PX_PER_M = 160;
const BACK_SIDE = 420;   // px mirrored onto each side of the backdrop

const img = sharp(SRC);
const { width: IW, height: IH } = await img.metadata();
const src = await img.removeAlpha().raw().toBuffer();

{
  const h = CUT_Y, w = IW + 2 * BACK_SIDE, out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sx = x - BACK_SIDE;
      if (sx < 0) sx = -sx - 1; else if (sx >= IW) sx = 2 * IW - sx - 1;
      src.copy(out, (y * w + x) * 3, (y * IW + sx) * 3, (y * IW + sx) * 3 + 3);
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 86 }).toFile(path.join(OUT, 'feira_back.webp'));
  console.log('feira_back.webp', w + 'x' + h);
}

{
  // A tile of the square (the open middle, near the fight line), rectified to a top view; the game
  // repeats it mirrored over the whole floor (TILE metres per copy).
  const [x0, x1] = TILE_X, [z0, z1] = TILE_Z;
  const sample = (x, y, o, out) => {
    x = Math.max(0, Math.min(IW - 1.001, x)); y = Math.max(0, Math.min(IH - 1.001, y));
    const xa = Math.floor(x), ya = Math.floor(y), fx = x - xa, fy = y - ya;
    for (let c = 0; c < 3; c++) {
      const p = (yy, xx) => src[(yy * IW + xx) * 3 + c];
      const v = (p(ya, xa) * (1 - fx) + p(ya, xa + 1) * fx) * (1 - fy) + (p(ya + 1, xa) * (1 - fx) + p(ya + 1, xa + 1) * fx) * fy;
      out[o + c] = Math.round(v);
    }
  };
  const w = Math.round((x1 - x0) * PX_PER_M), h = Math.round((z1 - z0) * PX_PER_M), out = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++) {
    const D = ZCAM - (z0 + (j + 0.5) / PX_PER_M), y = HORIZON + FH / D;
    for (let i = 0; i < w; i++) sample(CX + (F * (x0 + (i + 0.5) / PX_PER_M)) / D, y, (j * w + i) * 3, out);
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 86 }).toFile(path.join(OUT, 'feira_floor.webp'));
  console.log('feira_floor.webp', w + 'x' + h, 'tile', (x1 - x0).toFixed(2) + ' x ' + (z1 - z0).toFixed(2), 'm; backdrop', (F / (ZCAM - zAt(CUT_Y))).toFixed(1), 'px/m at z', zAt(CUT_Y).toFixed(2));
}
for (const f of ['feira_back.webp', 'feira_floor.webp']) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
