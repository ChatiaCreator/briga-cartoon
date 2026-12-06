// Builds the Marco Zero stage (Recife at sunset) from the painting tools/stages_src/marcozero3.png:
//   assets/stages/marcozero_back.webp   the painting down to the stone bollards, sides mirrored for wide screens
//   assets/stages/marcozero_floor.webp  the square with the compass rose seen from above (unprojected)
// Usage: cd tools/optimize && node stage_marcozero.mjs
//
// As in stage_whitehouse.mjs: the square is read as a floor seen by a camera looking straight
// ahead, vanishing point (CX, HORIZON), focal length F px. A floor point at depth D in front of
// that camera shows up at y = HORIZON + FH / D, x = CX + F * X / D (FH = F * camera height).
// Measured on the painting: the sea's horizon (y 354) and the centre line of the compass rose's dark
// ring (x 451..1719 at its widest, y 460..696, a circle on the floor) give F ~ 1023 px and the
// ring's centre on row 516, put on the fight line (z = 0). Past the painting (behind, in front,
// sideways) the paving is mirrored.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'tools/stages_src/marcozero3.png');
const OUT = path.join(ROOT, 'assets/stages');

const CX = 1085, HORIZON = 354, F = 1023, CAM_H = 1.5, FH = F * CAM_H;
const ROSE_Y = 516;
const CUT_Y = 442;              // backdrop bottom: the foot of the bollards and the chain
const FRONT = [708, 722];       // plain paving below the rose's ring, mirrored past the painting
const ZCAM = FH / (ROSE_Y - HORIZON);
const zAt = (y) => ZCAM - FH / (y - HORIZON);
// The side pavements, house fronts and planters reach down to row 510, outside x 450..1880.
const cleanHalf = (y) => (y < 512 ? Math.min(CX - 450, 1880 - CX) : CX);
// Floor texture: X in [-W/2, W/2], Z from Z0 (far, under the backdrop) to Z0 + DEPTH. Keep the
// numbers in src/render/marcozero.js (FLOOR) in step.
const W = 40, Z0 = -9.5, DEPTH = 20, PX_PER_M = 56;
const BACK_SIDE = 420;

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
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 86 }).toFile(path.join(OUT, 'marcozero_back.webp'));
  const zb = zAt(CUT_Y), ppm = F / (ZCAM - zb);
  console.log('marcozero_back.webp', w + 'x' + h, `stands at z ${zb.toFixed(2)}, ${ppm.toFixed(2)} px/m: ${(w / ppm).toFixed(2)} x ${(h / ppm).toFixed(2)} m, painting centre x ${((BACK_SIDE + CX) / ppm - w / ppm / 2).toFixed(2)}`);
}

{
  const zFar = zAt(CUT_Y + 3), zFront = [zAt(FRONT[0]), zAt(FRONT[1])];
  const mirror = (v, a, b) => { const L = b - a; let t = (v - a) % (2 * L); if (t < 0) t += 2 * L; return a + (t > L ? 2 * L - t : t); };
  // Behind the painted floor: its far strip, mirrored; in front: the plain band, mirrored.
  const floorZ = (Z) => (Z < zFar ? mirror(Z, zFar, zFar + 1.5) : Z > zFront[1] ? mirror(Z, zFront[0], zFront[1]) : Z);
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
    const halfX = (cleanHalf(y) * D) / F;
    for (let i = 0; i < w; i++) {
      const X = mirror(-W / 2 + (i + 0.5) / PX_PER_M, -halfX, halfX);
      sample(CX + (F * X) / D, y, (j * w + i) * 3, out);
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 84 }).toFile(path.join(OUT, 'marcozero_floor.webp'));
  console.log('marcozero_floor.webp', w + 'x' + h, `painted square z ${zFar.toFixed(2)}..${zFront[1].toFixed(2)} m, rose at z 0, painting camera z ${ZCAM.toFixed(2)}`);
}
for (const f of ['marcozero_back.webp', 'marcozero_floor.webp']) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
