// Builds the light game assets from the source models in tools/models_src:
//   assets/models/<fighter>.glb  mesh + skeleton only (textures resized to WebP, meshopt geometry)
//   assets/models/anims.glb      every animation (each model's own clips as "<model>:<clip>",
//                                 Mixamo and extra clips as "mixamo:<clip>"), resampled + meshopt.
// Usage: cd tools/optimize && npm install && node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'tools/models_src');
const OUT = path.join(ROOT, 'assets/models');
const FIGHTERS = ['hotmonster', 'flash', 'genildo', 'anderon', 'hgl', 'davidson', 'trump', 'lula', 'hallsmonster', 'gustavo', 'lula_presidente', 'arthur', 'kazaa', 'jorge', 'flash_sport', 'genildo_mal', 'flash4', 'genildo_bope'];

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const kb = (f) => `${(fs.statSync(f).size / 1024).toFixed(0)} KB`;

// ---- Fighters ----
// --anims-only: rebuild just assets/models/anims.glb (the fighters' meshes stay as they are).
// --only=<fighter>: rebuild just that fighter's mesh (and the animations).
const ANIMS_ONLY = process.argv.includes('--anims-only');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
// Fighters whose mesh comes from another file (hotmonster.glb stays: it is the reference rig
// and carries its own clips; its Mixamo-rigged body is hotmonster_mixamo.glb).
const MODEL_FILE = { hotmonster: 'hotmonster2_mixamo', anderon: 'anderon2_mixamo', davidson: 'davidson_mixamo', hgl: 'hgl_mixamo', flash: 'flash_mixamo', gustavo: 'gustavo_mixamo', trump: 'trump_mixamo', lula: 'lula_mixamo', arthur: 'arthur_mixamo', kazaa: 'kazaa2_mixamo', jorge: 'jorge2_mixamo', genildo: 'genildo3_mixamo', flash_sport: 'flash_sport_mixamo', genildo_mal: 'genildo_mal_mixamo', flash4: 'flash4_mixamo', genildo_bope: 'genildo_bope_mixamo' };
for (const name of ANIMS_ONLY ? [] : ONLY ? [ONLY] : FIGHTERS) {
  const doc = await io.read(path.join(SRC, `${MODEL_FILE[name] || name}.glb`));
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  await doc.transform(
    prune(), dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }),
    // 'high' also stores positions, normals and UVs as compact integers (KHR_mesh_quantization):
    // about 22% smaller for the seven fighters, no visible difference.
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  const out = path.join(OUT, `${name}.glb`);
  await io.write(out, doc);
  console.log(name.padEnd(12), kb(path.join(SRC, `${MODEL_FILE[name] || name}.glb`)), '->', kb(out));
}

// ---- Animations ----
// flash_anims.glb: the first Flash model, kept for its own clips (the current flash.glb has none).
// Base: Hotmonster's bare node tree (also the reference rig for retargeting).
const base = await io.read(path.join(SRC, 'hotmonster.glb'));
const root = base.getRoot();
for (const m of root.listMeshes()) m.dispose();
for (const s of root.listSkins()) s.dispose();
for (const m of root.listMaterials()) m.dispose();
for (const t of root.listTextures()) t.dispose();
const nodeByName = new Map(root.listNodes().map((n) => [n.getName(), n]));
const buffer = root.listBuffers()[0];
function copyAccessor(acc, arr = null) {
  return base.createAccessor().setType(acc.getType()).setArray(arr || acc.getArray().slice()).setBuffer(buffer)
    .setNormalized(acc.getNormalized());
}
// Only clips the game actually names in its code are kept.
const code = ['golpes.js', 'poses.js', 'character.js', 'view.js'].map((f) => fs.readFileSync(path.join(ROOT, 'src/render', f), 'utf8')).join('\n')
  + fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
const used = (name) => code.includes(`'${name}'`) || code.includes(`"${name}"`);
// Long clips cut down to the parts the game plays: windows [from, to] (s) laid end to end with
// a 0.1 s gap. Keep src/render/poses.js in step with the new times.
const SPLICE = { Talking_On_A_Cell_Phone: [[0, 7.8], [34.4, 36.6]], Smoking: [[0, 9.3]] };
function splice(times, values, size, windows) {
  const t = [], v = [];
  let offset = 0;
  for (const [a, b] of windows) {
    for (let i = 0; i < times.length; i++) {
      if (times[i] < a || times[i] > b) continue;
      t.push(times[i] - a + offset);
      for (let k = 0; k < size; k++) v.push(values[i * size + k]);
    }
    offset += b - a + 0.1;
  }
  return [new Float32Array(t), new Float32Array(v)];
}
// The game only plays bone rotations, plus the hips position (no scale, no other offsets).
const keepChannel = (node, p) => p === 'rotation' || (p === 'translation' && /Hips$/.test(node.getName()));
for (const a of root.listAnimations()) {
  if (!used(a.getName())) { a.dispose(); continue; }
  a.setName(`hotmonster:${a.getName()}`);
  for (const ch of a.listChannels()) if (!keepChannel(ch.getTargetNode(), ch.getTargetPath())) ch.dispose();
}

const sources = [['flash_anims', 'flash'], ['anderon', 'anderon'], ['hgl', 'hgl'], ['davidson', 'davidson'], ['trump', 'trump'], ['hallsmonster', 'hallsmonster'], ['extra_anims', 'mixamo'], ['mixamo_anims', 'mixamo'], ['ual_anims', 'mixamo']];
// Licensed pack clips (not in git): included when the file is present.
const hasMotifect = fs.existsSync(path.join(SRC, 'motifect_anims.glb'));
if (hasMotifect) sources.push(['motifect_anims', 'mixamo']);
// The Motifect Emotes & Social and Fantasy & Magic packs (MO_* clips, also not in git).
const hasMotifect2 = fs.existsSync(path.join(SRC, 'motifect2_anims.glb'));
if (fs.existsSync(path.join(SRC, 'motifect2_anims.glb'))) sources.push(['motifect2_anims', 'mixamo']);
// Clips converted from .glb files (tools/mixamo/in_glb), e.g. Genildo's "Pistol Fire".
if (fs.existsSync(path.join(SRC, 'glb_anims.glb'))) sources.push(['glb_anims', 'mixamo']);
// Rokoko mocap clips (RK_*, tools/mixamo/in_rokoko).
if (fs.existsSync(path.join(SRC, 'rokoko_anims.glb'))) sources.push(['rokoko_anims', 'mixamo']);
// "Fight Animations" pack clips (FA_*, tools/mixamo/in_fa).
if (fs.existsSync(path.join(SRC, 'fa_anims.glb'))) sources.push(['fa_anims', 'mixamo']);
// Without that file (a fresh clone), the clips no source here provides are carried over from the
// current assets/models/anims.glb, so the licensed clips the game uses are not lost.
const keptNames = new Set();
if (!hasMotifect || !hasMotifect2) {
  const provided = new Set(root.listAnimations().map((a) => a.getName()));
  for (const [file, prefix] of sources) {
    for (const a of (await io.read(path.join(SRC, `${file}.glb`))).getRoot().listAnimations()) provided.add(`${prefix}:${a.getName()}`);
  }
  const current = await io.read(path.join(OUT, 'anims.glb'));
  for (const a of current.getRoot().listAnimations()) {
    if (provided.has(a.getName()) || !used(a.getName().replace(/^[a-z_]+:/, ''))) continue;
    keptNames.add(a.getName());
    const na = base.createAnimation(a.getName());
    const samplers = new Map();
    for (const ch of a.listChannels()) {
      const target = ch.getTargetNode() && nodeByName.get(ch.getTargetNode().getName());
      if (!target || !keepChannel(target, ch.getTargetPath())) continue;
      const s = ch.getSampler();
      if (!samplers.has(s)) {
        // Back to floats (the built file stores rotations as normalized 16-bit numbers).
        const toFloat = (acc) => {
          const arr = acc.getArray();
          if (!acc.getNormalized()) return new Float32Array(arr);
          const max = arr instanceof Int16Array ? 32767 : arr instanceof Int8Array ? 127 : arr instanceof Uint16Array ? 65535 : 255;
          return Float32Array.from(arr, (v) => Math.max(-1, v / max));
        };
        const out = base.createAccessor().setType(s.getOutput().getType()).setArray(toFloat(s.getOutput())).setBuffer(buffer);
        samplers.set(s, base.createAnimationSampler().setInterpolation(s.getInterpolation())
          .setInput(base.createAccessor().setType('SCALAR').setArray(toFloat(s.getInput())).setBuffer(buffer)).setOutput(out));
        na.addSampler(samplers.get(s));
      }
      na.addChannel(base.createAnimationChannel().setTargetNode(target).setTargetPath(ch.getTargetPath()).setSampler(samplers.get(s)));
    }
  }
  console.log(`a Motifect file was not found: kept ${keptNames.size} clips from the current anims.glb`);
}
// Clips mirrored in Blender (tools/blender/mirror_anim.py) can come out with the hips moved:
// "Fist Fight A Mirror" stood 12 cm higher than "Fist Fight A" (the fighter floated on every
// third SOCO+). Its hips are put back where the original's start: { clip: reference }.
// "Pistol Fire" (from a .glb) came out with the hips twice as high: lined up with "Pistol Idle".
const HIPS_LIKE = { Fist_Fight_A_Mirror: 'Fist_Fight_A', Pistol_Fire: 'Pistol_Idle' };
const srcDocs = [];
for (const [file, prefix] of sources) srcDocs.push([await io.read(path.join(SRC, `${file}.glb`)), prefix]);
const hipsStart = (name) => {
  for (const [doc] of srcDocs) {
    const a = doc.getRoot().listAnimations().find((x) => x.getName() === name);
    const ch = a && a.listChannels().find((c) => c.getTargetPath() === 'translation');
    if (ch) return Array.from(ch.getSampler().getOutput().getArray().slice(0, 3));
  }
  return null;
};
for (const [doc, prefix] of srcDocs) {
  for (const a of doc.getRoot().listAnimations()) {
    if (!used(a.getName())) continue;
    const like = HIPS_LIKE[a.getName()] && hipsStart(HIPS_LIKE[a.getName()]);
    const na = base.createAnimation(`${prefix}:${a.getName()}`);
    const samplers = new Map();
    for (const ch of a.listChannels()) {
      const target = ch.getTargetNode() && nodeByName.get(ch.getTargetNode().getName());
      if (!target || !keepChannel(target, ch.getTargetPath())) continue;
      const s = ch.getSampler();
      if (!samplers.has(s)) {
        let input = null, output = null;
        const win = SPLICE[a.getName()];
        if (win) [input, output] = splice(s.getInput().getArray(), s.getOutput().getArray(), s.getOutput().getElementSize(), win);
        if (like && ch.getTargetPath() === 'translation') {
          output = Float32Array.from(output || s.getOutput().getArray());
          const d = [0, 1, 2].map((k) => output[k] - like[k]);
          for (let i = 0; i < output.length; i++) output[i] -= d[i % 3];
        }
        samplers.set(s, base.createAnimationSampler().setInterpolation(s.getInterpolation())
          .setInput(copyAccessor(s.getInput(), input)).setOutput(copyAccessor(s.getOutput(), output)));
        na.addSampler(samplers.get(s));
      }
      na.addChannel(base.createAnimationChannel().setTargetNode(target).setTargetPath(ch.getTargetPath()).setSampler(samplers.get(s)));
    }
  }
}
await base.transform(resample({ tolerance: 0.002 }));
// Rotations as 16-bit normalized quaternions (allowed by core glTF for rotation outputs).
for (const a of root.listAnimations()) {
  for (const ch of a.listChannels()) {
    if (ch.getTargetPath() !== 'rotation') continue;
    const out = ch.getSampler().getOutput();
    if (out.getComponentType() !== 5126) continue;
    const f = out.getArray(), q = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, f[i])) * 32767);
    ch.getSampler().setOutput(base.createAccessor().setType('VEC4').setArray(q).setNormalized(true).setBuffer(buffer));
  }
}
await base.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const animOut = path.join(OUT, 'anims.glb');
await io.write(animOut, base);
const srcAnim = ['hotmonster', 'flash_anims', 'anderon', 'hgl', 'extra_anims', 'mixamo_anims'];
console.log('anims'.padEnd(12), root.listAnimations().length, 'clips ->', kb(animOut));
