// Re-orients a fighter's skeleton so every bone has the same rest orientation (world rotation)
// as the reference rig (Hotmonster's), keeping each joint where it is and the mesh untouched
// (the inverse bind matrices are recomputed). Clips made for the reference then play on it
// exactly. Needed for rigs made by Mixamo's auto-rigger, whose bones are rolled differently
// from the Tripo rigs (the torso twisted and the head tipped back otherwise).
// Usage: node match_rig.mjs <in.glb> <out.glb> [reference.glb]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as THREE from '../../vendor/three/build/three.module.min.js';

const [src, dst, refFile = '../models_src/hotmonster.glb'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const clean = (n) => n.replace(/^mixamorig[:_]?/, '');

// World matrices of every node of a document (scene roots downwards).
function worlds(root) {
  const W = new Map();
  const visit = (node, parent) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...node.getTranslation()),
      new THREE.Quaternion(...node.getRotation()), new THREE.Vector3(...node.getScale()));
    const w = parent ? parent.clone().multiply(m) : m;
    W.set(node, w);
    for (const c of node.listChildren()) visit(c, w);
  };
  for (const n of root.listScenes()[0].listChildren()) visit(n, null);
  return W;
}

const ref = (await io.read(refFile)).getRoot();
const refRot = new Map();
for (const [node, w] of worlds(ref)) {
  const q = new THREE.Quaternion(); w.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  refRot.set(clean(node.getName()), q);
}

const doc = await io.read(src);
const root = doc.getRoot();
const W = worlds(root);
const skin = root.listSkins()[0];
const joints = new Set(skin.listJoints());
// New world matrices: same position, reference rotation (unit scale).
const NW = new Map();
for (const [node, w] of W) {
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  w.decompose(p, q, s);
  const r = joints.has(node) && refRot.get(clean(node.getName()));
  NW.set(node, r ? new THREE.Matrix4().compose(p, r, new THREE.Vector3(1, 1, 1)) : w.clone());
}
// Local transforms from the new world matrices.
let changed = 0;
for (const [node, nw] of NW) {
  if (!joints.has(node)) continue;
  const parent = node.getParentNode();
  const pw = parent ? NW.get(parent) : new THREE.Matrix4();
  const local = pw.clone().invert().multiply(nw);
  const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  local.decompose(t, q, s);
  node.setTranslation(t.toArray()).setRotation(q.toArray()).setScale([1, 1, 1]);
  changed++;
}
// Inverse bind matrices: the mesh stays where it was bound (mesh node world matrix M,
// joint world J): IBM = J^-1 * M_bind, keeping the old bind relation of the mesh to the world.
const ibmAcc = skin.getInverseBindMatrices();
const old = ibmAcc.getArray();
const out = new Float32Array(old.length);
skin.listJoints().forEach((j, i) => {
  const oldIbm = new THREE.Matrix4().fromArray(old, i * 16);
  // Bind-space vertex v: old world = W_old(j) * oldIbm * v. Keep it: newIbm = NW(j)^-1 * W_old(j) * oldIbm.
  const m = NW.get(j).clone().invert().multiply(W.get(j)).multiply(oldIbm);
  m.toArray(out, i * 16);
});
ibmAcc.setArray(out);
await io.write(dst, doc);
console.log('re-oriented', changed, 'joints ->', dst);
