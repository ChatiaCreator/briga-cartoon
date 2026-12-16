// Menu and fighter-select art: the cage background, the portrait frame and the arena thumbnails.
// Usage: cd tools/optimize && node ui_assets.mjs
import sharp from 'sharp';
import fs from 'node:fs';
const SRC = '../stages_src', UI = '../../assets/ui';
await sharp(`${SRC}/cage_bg.png`).resize(1920, 1080, { fit: 'cover' }).webp({ quality: 80 }).toFile(`${UI}/cage_bg.webp`);
await sharp(`${SRC}/card_frame.png`).resize(360, 360).webp({ quality: 88, alphaQuality: 90 }).toFile(`${UI}/card_frame.webp`);
// Arena thumbnails: a 5:3 window of each panorama, centred where the arena is most recognisable.
fs.mkdirSync(`${UI}/arenas`, { recursive: true });
const ARENAS = { petshop: ['petshop_wall', 0.42], marcozero: ['marcozero_back', 0.2], feira: ['feira_back', 0.14], boaviagem: ['boaviagem_back', 0.62],
  laje: ['laje_back', 0.82], garagem: ['garagem_back', 0.3], freicaneca: ['freicaneca_back', 0.42], base: ['base_back', 0.4], whitehouse: ['whitehouse_back', 0.5] };
for (const [id, [file, cx]] of Object.entries(ARENAS)) {
  const img = sharp(`../../assets/stages/${file}.webp`); const { width: W, height: H } = await img.metadata();
  const w = Math.round(H * 5 / 3), left = Math.max(0, Math.min(W - w, Math.round(W * cx - w / 2)));
  await img.extract({ left, top: 0, width: w, height: H }).resize(300, 180).webp({ quality: 78 }).toFile(`${UI}/arenas/${id}.webp`);
}
await sharp(`${SRC}/cage_bg.png`).resize(300, 180, { fit: 'cover' }).webp({ quality: 78 }).toFile(`${UI}/arenas/random.webp`);
console.log('ok');
