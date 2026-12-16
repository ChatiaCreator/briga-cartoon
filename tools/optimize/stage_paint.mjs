// Builds a "painted" stage (src/render/painted.js) from the player's painting
// tools/stages_src/<name>.png (2172 x 724, the floor in the lower part):
//   assets/stages/<name>_back.webp   the painting down to the far edge of the floor, sides mirrored
//   assets/stages/<name>_floor.webp  the floor seen from above (unprojected from the painting)
// and prints the numbers for PAINTED[<name>] in src/render/painted.js.
// Usage: cd tools/optimize && node stage_paint.mjs <name>
//
// As in stage_whitehouse.mjs: the floor is read as seen by a camera looking straight ahead,
// vanishing point (CX, HORIZON), focal length F px, camera CAM_H metres high. A floor point at
// depth D in front of that camera shows up at y = HORIZON + F * CAM_H / D, x = CX + F * X / D.
// The row FIGHT_Y is the fight line (z = 0). Past the painting (behind, in front, sideways) and
// where things stand on the floor (outside clean(y)), the floor is mirrored.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Per painting (px of the 2172 x 724 painting). clean: [fromRow, xMin, xMax] bands, the first
// whose fromRow <= y gives the floor's clear width on that row (things standing on it outside).
const STAGES = {
  // Car repair garage: the back wall's foot at y 470; a tool cart (0.9 m wide, 156 px, foot at
  // y 495) and the floor's yellow lines give the horizon and the camera height.
  garagem: { CX: 1086, HORIZON: 290, CAM_H: 1.18, CUT_Y: 472, FIGHT_Y: 600,
    clean: [[560, 0, 2172], [0, 400, 1740]] },
  // Rooftop ("laje") at sunset: the parapet's foot at y 448 (1 m = 98 px), the far city's
  // horizon at y 271.
  laje: { CX: 1086, HORIZON: 271, CAM_H: 1.8, CUT_Y: 450, FIGHT_Y: 590,
    clean: [[545, 170, 1860], [0, 360, 1600]] },
  // Boa Viagem beach: the promenade's low wall at y 491 (0.5 m = 50 px), the sea's horizon at
  // y 301.
  boaviagem: { CX: 1086, HORIZON: 301, CAM_H: 1.9, CUT_Y: 493, FIGHT_Y: 612,
    clean: [[515, 0, 2172], [0, 420, 1740]] },
  // Rua Frei Caneca: a repair shop seen straight on; the backdrop ends at the curb's foot (y 577),
  // the fighters stand on the cobbled street. The yellow bollards (0.9 m, 80 px, foot at y 555)
  // and the shop's door give the camera height; the cobbles' rows are too loosely painted to read.
  freicaneca: { CX: 1086, HORIZON: 375, CAM_H: 2.0, CUT_Y: 578, FIGHT_Y: 640,
    clean: [[0, 0, 2172]] },
  // BASE Gaming: the lan house's black wall and glass entrance seen straight on, at night. The
  // backdrop ends at the curb's foot (y 590), the fighters stand on the wet asphalt. The entrance
  // floor's tiles run towards the doors (horizon ~y 460); the wall (~2.5 m, ~213 px) gives the
  // camera height.
  base: { CX: 1086, HORIZON: 460, CAM_H: 1.1, CUT_Y: 590, FIGHT_Y: 655,
    clean: [[0, 0, 2172]] },
};
const F = 1000, BACK_SIDE = 420, W = 36, PX_PER_M = 56;

const name = process.argv[2];
const S = STAGES[name];
if (!S) throw new Error('unknown stage ' + name + ' (' + Object.keys(STAGES).join(', ') + ')');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, `tools/stages_src/${name}.png`);
const OUT = path.join(ROOT, 'assets/stages');

const { CX, HORIZON, CAM_H, CUT_Y, FIGHT_Y } = S;
const FH = F * CAM_H;
const ZCAM = FH / (FIGHT_Y - HORIZON);
const zAt = (y) => ZCAM - FH / (y - HORIZON);
const clean = (y) => S.clean.find(([from]) => y >= from);

const img = sharp(SRC);
const { width: IW, height: IH } = await img.metadata();
const src = await img.removeAlpha().raw().toBuffer();

// Backdrop.
const zBack = zAt(CUT_Y), ppm = F / (ZCAM - zBack);
{
  const h = CUT_Y, w = IW + 2 * BACK_SIDE, out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sx = x - BACK_SIDE;
      if (sx < 0) sx = -sx - 1; else if (sx >= IW) sx = 2 * IW - sx - 1;
      src.copy(out, (y * w + x) * 3, (y * IW + sx) * 3, (y * IW + sx) * 3 + 3);
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 86 }).toFile(path.join(OUT, `${name}_back.webp`));
}
// Top edge colour (fills the sky above the painting on tall screens).
let sky = [0, 0, 0];
for (let x = 0; x < IW; x++) for (let c = 0; c < 3; c++) sky[c] += src[(2 * IW + x) * 3 + c] / IW;
sky = sky.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// Floor: from Z0 (under the backdrop) to Z0 + DEPTH (behind the game's camera).
// (reaches under the backdrop, which painted.js draws at z -5.6)
const Z0 = Math.min(Math.floor(zBack) - 1, -6), DEPTH = Math.ceil(11 - Z0);
{
  const zFar = zAt(CUT_Y + 3), zFront = [zAt(IH - 50), zAt(IH - 2)];
  const mirror = (v, a, b) => { const L = b - a; let t = (v - a) % (2 * L); if (t < 0) t += 2 * L; return a + (t > L ? 2 * L - t : t); };
  const floorZ = (Z) => (Z < zFar ? mirror(Z, zFar, zFar + 1.2) : Z > zFront[1] ? mirror(Z, zFront[0], zFront[1]) : Z);
  const sample = (x, y, o, out) => {
    x = Math.max(0, Math.min(IW - 1.001, x)); y = Math.max(0, Math.min(IH - 1.001, y));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    for (let c = 0; c < 3; c++) {
      const p = (yy, xx) => src[(yy * IW + xx) * 3 + c];
      const v = (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) + (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy;
      out[o + c] = Math.round(v);
    }
  };
  const w = W * PX_PER_M, h = DEPTH * PX_PER_M, out = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++) {
    const Z = floorZ(Z0 + (j + 0.5) / PX_PER_M);
    const D = ZCAM - Z;
    const y = HORIZON + FH / D;
    const [, xMin, xMax] = clean(y);
    const a = ((xMin - CX) * D) / F, b = ((xMax - CX) * D) / F;
    for (let i = 0; i < w; i++) {
      const X = mirror(-W / 2 + (i + 0.5) / PX_PER_M, a, b);
      sample(CX + (F * X) / D, y, (j * w + i) * 3, out);
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 84 }).toFile(path.join(OUT, `${name}_floor.webp`));
}
const r = (v) => +v.toFixed(2);
const backW = (IW + 2 * BACK_SIDE) / ppm;
console.log(`  ${name}: { back: { w: ${r(backW)}, h: ${r(CUT_Y / ppm)}, z: ${r(zBack)}, x: ${r(backW / 2 - (BACK_SIDE + CX) / ppm)} }, floor: { w: ${W}, d: ${DEPTH}, z: ${r(Z0 + DEPTH / 2)} }, sky: 0x${sky} },`);
for (const f of [`${name}_back.webp`, `${name}_floor.webp`]) console.log('  //', f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
