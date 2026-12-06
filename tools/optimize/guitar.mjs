// Jorge's electric guitar (made in Meshy, text-to-3D, tools/models_src/guitar.glb) for the game:
// assets/models/guitar.glb with the textures as small WebP and meshopt geometry.
// Usage: cd tools/optimize && node guitar.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, textureCompress, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(ROOT, 'tools/models_src/guitar.glb'));
const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
console.log('bounds', JSON.stringify(getBounds(scene)));
for (const t of doc.getRoot().listTextures()) console.log('texture', t.getName(), t.getMimeType(), t.getSize());
for (const m of doc.getRoot().listMaterials()) console.log('material', m.getName(), m.getBaseColorTexture() ? 'base' : '', m.getNormalTexture() ? 'normal' : '', m.getMetallicRoughnessTexture() ? 'mr' : '');
// The game draws it with a toon material from the colour map only.
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null); }
await doc.transform(prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }));
const out = path.join(ROOT, 'assets/models/guitar.glb');
await io.write(out, doc);
console.log('guitar.glb', (fs.statSync(out).size / 1024).toFixed(0), 'KB');
