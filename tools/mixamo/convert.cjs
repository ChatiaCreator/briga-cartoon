// Converts Mixamo .fbx animations (downloaded "Without Skin") into tools/models_src/mixamo_anims.glb (then run tools/optimize/build.mjs),
// retargeted to the fighters' skeleton. Usage: node tools/mixamo/convert.cjs  (needs the local
// server on :8765 and Playwright). Clip names come from the file names in tools/mixamo/in/.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../..');
const IN = path.join(__dirname, 'in');
const OUT = path.join(ROOT, 'tools/models_src/mixamo_anims.glb');

function readGlbJson(file) {
  const b = fs.readFileSync(file);
  return JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)));
}

(async () => {
  // in/ holds Mixamo clips; in_motifect/ holds clips with the Motifect rig (bone names mapped).
  const files = fs.readdirSync(IN).filter((f) => f.toLowerCase().endsWith('.fbx')).sort().map((f) => ['in/' + f, null]);
  const IN2 = path.join(__dirname, 'in_motifect');
  if (fs.existsSync(IN2)) for (const f of fs.readdirSync(IN2).filter((x) => x.toLowerCase().endsWith('.fbx')).sort()) files.push(['in_motifect/' + f, 'motifect']);
  // in_motifect2/ holds the Motifect Emotes & Social and Fantasy & Magic packs (same rig as
  // in_motifect/, kept out of git): converted to motifect2_anims.glb as "MO_<file>".
  const IN3 = path.join(__dirname, 'in_motifect2');
  if (fs.existsSync(IN3)) for (const f of fs.readdirSync(IN3).filter((x) => x.toLowerCase().endsWith('.fbx')).sort()) files.push(['in_motifect2/' + f, 'motifect', null, 'MO_' + f.replace(/\.fbx$/i, ''), 'motifect2']);
  // in_ual/ holds Quaternius' "Universal Animation Library" (CC0, Unreal-style rig, one file with
  // 43 clips, kept out of git): only UAL_CLIPS are converted, to ual_anims.glb as "UAL_<clip>".
  const UAL = path.join(__dirname, 'in_ual', 'UAL1_Standard.fbx');
  const UAL_CLIPS = ['Punch_Cross', 'Roll'];
  if (fs.existsSync(UAL)) for (const c of UAL_CLIPS) files.push(['in_ual/UAL1_Standard.fbx', 'ual', c]);
  // in_ual2/: the second library (same rig, CC0, free "Standard" version), as "UAL2_<clip>".
  const UAL2 = path.join(__dirname, 'in_ual2', 'UAL2_Standard.fbx');
  const UAL2_CLIPS = ['Sword_Regular_A', 'Sword_Regular_A_Rec', 'Sword_Regular_B', 'Sword_Regular_B_Rec', 'Sword_Regular_C', 'Sword_Regular_Combo', 'Sword_Heavy_Combo'];
  if (fs.existsSync(UAL2)) for (const c of UAL2_CLIPS) files.push(['in_ual2/UAL2_Standard.fbx', 'ual', c, 'UAL2_' + c]);
  // in_rokoko/ holds Rokoko mocap clips ("Rokoko_Default" rig, from the free Mocap Packs on
  // Gumroad; kept out of git): converted to rokoko_anims.glb as "RK_<file>" (leading number dropped).
  const INR = path.join(__dirname, 'in_rokoko');
  if (fs.existsSync(INR)) for (const f of fs.readdirSync(INR).filter((x) => x.toLowerCase().endsWith('.fbx')).sort()) files.push(['in_rokoko/' + f, 'rokoko', null, 'RK_' + f.replace(/\.fbx$/i, '').replace(/^\d+_/, ''), 'rokoko']);
  // in_rokoko_mx/ holds Rokoko mocap already on the Mixamo rig (the free "Combat" pack, files
  // "<Name>_mixamo.fbx"; kept out of git): also into rokoko_anims.glb, as "RK_<Name>".
  const INRM = path.join(__dirname, 'in_rokoko_mx');
  if (fs.existsSync(INRM)) for (const f of fs.readdirSync(INRM).filter((x) => x.toLowerCase().endsWith('.fbx')).sort()) files.push(['in_rokoko_mx/' + f, null, null, 'RK_' + f.replace(/\.fbx$/i, '').replace(/_mixamo$/i, ''), 'rokoko']);
  // in_fa/ holds clips of the "Fight Animations" pack (Unreal Marketplace, UE4 mannequin rig; raw files kept
  // out of git): converted to fa_anims.glb as "FA_<file without the A_>".
  const INFA = path.join(__dirname, 'in_fa');
  if (fs.existsSync(INFA)) for (const f of fs.readdirSync(INFA).filter((x) => x.toLowerCase().endsWith('.fbx')).sort()) files.push(['in_fa/' + f, 'ual', null, 'FA_' + f.replace(/\.fbx$/i, '').replace(/^A_/, ''), 'fa']);
  // in_glb/ holds single clips saved as .glb with an Unreal-style rig (e.g. Genildo's "Pistol Fire"):
  // converted to glb_anims.glb, named after the file.
  const GLBS = path.join(__dirname, 'in_glb');
  if (fs.existsSync(GLBS)) for (const f of fs.readdirSync(GLBS).filter((x) => x.toLowerCase().endsWith('.glb')).sort()) files.push(['in_glb/' + f, 'ual', null, f.replace(/\.glb$/i, ''), 'glb']);
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  await p.goto('http://127.0.0.1:8765/tools/mixamo/convert.html');
  await p.waitForFunction('window.ready===true', null, { timeout: 60000 });
  const clips = [];
  for (const [f, map, clip = null, name = null, pack = null] of files) {
    const r = await p.evaluate(([u, m, c]) => window.convert(u, 30, m, c), [f, map, clip]);
    clips.push({ name: name || (clip ? 'UAL_' + clip : path.basename(f).replace(/\.fbx$/i, '')), map, pack, ...r });
    console.log(f, r.duration.toFixed(2) + 's', Object.keys(r.rot).length, 'bones');
  }
  await b.close();

  // Mixamo clips go to mixamo_anims.glb (in the repository); clips from licensed packs whose
  // raw data may not be redistributed (Motifect) go to motifect_anims.glb, kept out of git.
  writeGlb(OUT, clips.filter((c) => !c.map && !c.pack));
  const lic = clips.filter((c) => c.map === 'motifect' && !c.pack);
  if (lic.length) writeGlb(path.join(ROOT, 'tools/models_src/motifect_anims.glb'), lic);
  const lic2 = clips.filter((c) => c.pack === 'motifect2');
  if (lic2.length) writeGlb(path.join(ROOT, 'tools/models_src/motifect2_anims.glb'), lic2);
  const ual = clips.filter((c) => c.map === 'ual' && !c.pack);
  if (ual.length) writeGlb(path.join(ROOT, 'tools/models_src/ual_anims.glb'), ual);
  const rk = clips.filter((c) => c.pack === 'rokoko');
  if (rk.length) writeGlb(path.join(ROOT, 'tools/models_src/rokoko_anims.glb'), rk);
  const fa = clips.filter((c) => c.pack === 'fa');
  if (fa.length) writeGlb(path.join(ROOT, 'tools/models_src/fa_anims.glb'), fa);
  const glbs = clips.filter((c) => c.pack === 'glb');
  if (glbs.length) writeGlb(path.join(ROOT, 'tools/models_src/glb_anims.glb'), glbs);
})();

function writeGlb(out, list) {
  // GLB with the fighters' bare node tree and one animation per clip.
  const src = readGlbJson(path.join(ROOT, 'tools/models_src/hotmonster.glb'));
  const nodes = src.nodes.map((n) => { const m = { ...n }; delete m.mesh; delete m.skin; return m; });
  const clean = (n) => (n || '').replace(/^mixamorig[:_]?/, '');
  const index = new Map(nodes.map((n, i) => [clean(n.name), i]));
  const chunks = [], accessors = [], bufferViews = []; let off = 0;
  const add = (arr, type, minmax) => {
    const buf = Buffer.from(new Float32Array(arr).buffer);
    chunks.push(buf); bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length }); off += buf.length;
    const comps = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    const a = { bufferView: bufferViews.length - 1, componentType: 5126, count: arr.length / comps, type };
    if (minmax) { a.min = [Math.min(...arr)]; a.max = [Math.max(...arr)]; }
    accessors.push(a); return accessors.length - 1;
  };
  const animations = list.map((c) => {
    const input = add(c.times, 'SCALAR', true);
    const samplers = [], channels = [];
    for (const [bone, vals] of Object.entries(c.rot)) {
      if (!index.has(bone)) continue;
      samplers.push({ input, output: add(vals, 'VEC4'), interpolation: 'LINEAR' });
      channels.push({ sampler: samplers.length - 1, target: { node: index.get(bone), path: 'rotation' } });
    }
    samplers.push({ input, output: add(c.hipsPos, 'VEC3'), interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node: index.get('Hips'), path: 'translation' } });
    return { name: c.name, samplers, channels };
  });
  const json = { asset: { version: '2.0', generator: 'briga mixamo convert' }, scene: 0, scenes: src.scenes, nodes, animations, accessors, bufferViews, buffers: [{ byteLength: off }] };
  let js = Buffer.from(JSON.stringify(json)); while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (len, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(len, 0); h.write(type, 4); return h; };
  fs.writeFileSync(out, Buffer.concat([head, ch(js.length, 'JSON'), js, ch(bin.length, 'BIN\0'), bin]));
  console.log('wrote', out, fs.statSync(out).size, 'bytes,', animations.length, 'clips');
}
