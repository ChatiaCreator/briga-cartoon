// Loads a Mixamo-rigged GLB and poses it each frame, either from an animation clip or from
// procedural pose parameters (hand/foot IK targets, spine and head rotation, body tilt).
// Pose coordinates are in "model space": +Z forward, +Y up, +X the character's left,
// in model units (the models are 1 unit tall).
import * as THREE from 'three';
import { contactSamples, contactHeight, supportFeet } from './footing.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const HEIGHT = 1.8; // metres on screen
// Clips authored too low, even on the reference rig: raised this much (model units).
const CLIP_LIFT = { Crouch_Idle: 0.028, Crouch_To_Stand: 0.02 };
const IN_PLACE = new Set(['run', 'Short_Step_Forward', 'Step_Backward']);

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder); // models are compressed (tools/optimize/build.mjs)
const bufferCache = new Map();
const progress = new Map(); // url -> [bytes loaded, bytes total]

// Downloads a file once (later calls share it), recording progress for loading bars.
function download(url) {
  if (!bufferCache.has(url)) {
    // Hosts that can't serve .glb get a base64 copy (see the "briga-b64" meta tag).
    const b64 = !!document.querySelector('meta[name="briga-b64"]');
    progress.set(url, [0, 0]);
    bufferCache.set(url, fetch(b64 ? `${url}.b64.txt` : url).then(async (r) => {
      if (!r.ok) throw new Error(`Não foi possível carregar ${url} (${r.status})`);
      const total = Number(r.headers.get('content-length')) || 0;
      let bytes;
      if (r.body && r.body.getReader) {
        const reader = r.body.getReader(), parts = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value); got += value.length;
          progress.set(url, [got, Math.max(total, got)]);
        }
        bytes = new Uint8Array(got);
        let o = 0;
        for (const p of parts) { bytes.set(p, o); o += p.length; }
      } else {
        bytes = new Uint8Array(await r.arrayBuffer());
      }
      progress.set(url, [bytes.length, bytes.length]);
      if (!b64) return bytes.buffer;
      const bin = atob(new TextDecoder().decode(bytes).trim());
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.buffer;
    }));
  }
  return bufferCache.get(url);
}

// Starts downloading a model in the background (e.g. when its card is picked).
export function prefetch(url) { download(url).catch(() => {}); }

// 0..1 for a set of files (files not started yet count as 0).
export function downloadProgress(urls) {
  let got = 0, total = 0;
  for (const u of urls) {
    const [g, t] = progress.get(u) || [0, 0];
    const est = t || 1_000_000;
    got += Math.min(g, est); total += est;
  }
  return total ? got / total : 1;
}

export async function loadGLTF(url) {
  const buf = await download(url);
  // Parse a fresh copy each time so two fighters can use the same character.
  return loader.parseAsync(buf.slice(0), '');
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _e = new THREE.Euler();

function interpolateKeys(bone, interp, t, start, end) {
  bone.quaternion.fromArray(interp.evaluate(start));
  _q1.fromArray(interp.evaluate(end));
  bone.quaternion.slerp(_q1, (t - start) / (end - start));
}

function boneByName(root, name) {
  return root.getObjectByName('mixamorig' + name) || root.getObjectByName('mixamorig:' + name);
}

function setWorldQuaternion(bone, qWorld) {
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(qWorld));
  bone.updateMatrixWorld(true);
}

// Rotate `bone` (in world space) so the direction bone→from points towards bone→to.
function aim(bone, from, to) {
  const p = bone.getWorldPosition(_v3);
  const a = _v1.subVectors(from, p).normalize();
  const b = _v2.subVectors(to, p).normalize();
  if (a.lengthSq() < 1e-8 || b.lengthSq() < 1e-8) return;
  _q1.setFromUnitVectors(a, b);
  bone.getWorldQuaternion(_q2);
  setWorldQuaternion(bone, _q1.multiply(_q2));
}

const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3();
const _T = new THREE.Vector3(), _K = new THREE.Vector3(), _dir = new THREE.Vector3(), _pole = new THREE.Vector3();

// Analytic two-bone IK: upper→mid→end reaches for `target`, bending towards `pole`.
export function twoBoneIK(upper, mid, end, target, pole) {
  upper.getWorldPosition(_A); mid.getWorldPosition(_B); end.getWorldPosition(_C);
  const la = _A.distanceTo(_B), lb = _B.distanceTo(_C);
  _dir.subVectors(target, _A);
  let d = _dir.length();
  if (d < 1e-5) return;
  _dir.divideScalar(d);
  d = Math.min(Math.max(d, Math.abs(la - lb) + 1e-4), la + lb - 1e-4);
  _T.copy(_A).addScaledVector(_dir, d);
  const cosA = (la * la + d * d - lb * lb) / (2 * la * d);
  const along = la * cosA;
  const h = Math.sqrt(Math.max(0, la * la - along * along));
  _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_pole.lengthSq() < 1e-8) _pole.set(0, -1, 0);
  _pole.normalize();
  _K.copy(_A).addScaledVector(_dir, along).addScaledVector(_pole, h);
  aim(upper, _B, _K);
  mid.getWorldPosition(_B); end.getWorldPosition(_C);
  aim(mid, _C, _T);
}

const _UP = new THREE.Vector3(0, 1, 0);
// Hand poses: the fingers never follow the clips (their finger keys were made for other hands and
// crumple the AI-made models' fingers). Fist by default; these clips get relaxed open hands
// (taunts, gestures, falls, throws, capoeira). A pose can force one with P.hands = 'fist' |
// 'open' | 'clip' (the clip's own fingers, limited).
const OPEN_HANDS = new RegExp('^(?:mixamo:)?(?:Talking_On|Taunt_|MO_(?!fist_pump|charge|shield|beast)|Salute|Bencao|Magic_|'
  + 'Knocked|Flying_Back_Death|Sweep_Fall|Getting_Up|Kip_Up|Shoulder_Throw|MA_Judo|MA_Wrestling|'
  + 'RK_(?!Biceps|BigFront|RoundHouse|Dumbbell)|Capoeira|Ginga|Au_To|Armada|Meia_Lua|Queshada|Martelo|Chapa|Pontera|'
  + 'Chapeu|Running_Slide|UAL_Roll|Jumping$|Idle$|angry|laugh|fold_arms|dance|make_a_call|sing|defeat|fall|press-up)');
// Pose transitions keep the old motion going for a moment (see Character.applyPose).
const IDQ = new THREE.Quaternion();
const INERTIA_DECAY = 0.72;     // speed kept from one 1/60 s to the next
const INERTIA_MAX_TURN = 0.3;   // radians per 1/60 s
const INERTIA_MAX_MOVE = 0.03;  // model units per 1/60 s
const GRIP_R = new THREE.Vector3(0, -0.12, 1).normalize();     // right hand: forward, wrist cocked a bit
const GRIP_L = new THREE.Vector3(-0.5, -0.05, 1).normalize();  // left hand: forward and across, under the right
// Rotation whose +Z is `f` and +Y is `t` (made orthogonal to f).
function basisQ(f, t) {
  const z = f.clone().normalize();
  const y = t.clone().addScaledVector(z, -t.dot(z)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

function makeOutline(mesh, thickness) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n transformed += normalize(objectNormal) * ${thickness.toFixed(4)};`,
    );
  };
  const outline = new THREE.SkinnedMesh(mesh.geometry, mat);
  outline.bind(mesh.skeleton, mesh.bindMatrix);
  outline.frustumCulled = false;
  outline.castShadow = false;
  return outline;
}

// Reference rig: the skeleton every clip was authored or converted for (Hotmonster's).
// Other models with the same bone names but differently rolled bones get their clips
// corrected on the fly (see Character.retarget).
let REF_REST = null;
let REF_HIPS = 0; // its standing hips height
export function setReferenceRig(root) {
  REF_REST = new Map();
  REF_HIPS = boneByName(root, 'Hips')?.position.y || 0;
  // anims.glb has no skin, so GLTFLoader imports its reference joints as plain nodes.
  root.traverse((o) => { if (o.isBone || o.name.startsWith('mixamorig')) REF_REST.set(o.name, o.quaternion.clone()); });
}

// The models carry a "neutral_bone" outside the body hierarchy. Vertices weighted to it stay
// behind when the body travels (lying down, lunging) and show up as long thin spikes, so
// redistribute the stray weight to a valid influence. If the neutral bone was the
// only influence, borrow weights from the surrounding surface, not from the hips.
function fixStrayWeights(mesh) {
  const bones = mesh.skeleton.bones;
  const stray = bones.findIndex((b) => /neutral_bone/i.test(b.name));
  if (stray < 0) return;
  const hips = bones.findIndex((b) => /Hips$/.test(b.name));
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  const unweighted = new Map();
  for (let v = 0; v < si.count; v++) {
    let lost = 0, best = -1, bestW = 0;
    for (let k = 0; k < 4; k++) {
      const i = si.getComponent(v, k), w = sw.getComponent(v, k);
      if (i === stray && w > 0) { lost += w; sw.setComponent(v, k, 0); }
      else if (w > bestW) { bestW = w; best = k; }
    }
    if (!lost) continue;
    if (best >= 0) sw.setComponent(v, best, sw.getComponent(v, best) + lost);
    else unweighted.set(v, new Set());
  }
  if (unweighted.size) {
    const positions = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const count = index?.count ?? positions.count;
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      unweighted.get(a)?.add(b).add(c);
      unweighted.get(b)?.add(a).add(c);
      unweighted.get(c)?.add(a).add(b);
    }
    const point = new THREE.Vector3(), neighborPoint = new THREE.Vector3();
    const alreadyWeighted = [];
    for (let v = 0; v < positions.count; v++) {
      if (!unweighted.has(v)) alreadyWeighted.push(v);
    }
    for (const [v, neighbors] of unweighted) {
      point.fromBufferAttribute(positions, v);
      let source = -1, distance = Infinity;
      const findClosest = (candidates) => {
        for (const n of candidates) {
          if (unweighted.has(n)) continue;
          const d = point.distanceToSquared(neighborPoint.fromBufferAttribute(positions, n));
          if (d < distance) { source = n; distance = d; }
        }
      };
      findClosest(neighbors);
      // UV seams and detached pieces may have no valid weight on adjacent triangles.
      if (source < 0) findClosest(alreadyWeighted);
      if (source >= 0) {
        for (let k = 0; k < 4; k++) {
          si.setComponent(v, k, si.getComponent(source, k));
          sw.setComponent(v, k, sw.getComponent(source, k));
        }
      } else {
        si.setComponent(v, 0, hips >= 0 ? hips : neutral);
        sw.setComponent(v, 0, 1);
      }
    }
  }
  si.needsUpdate = true; sw.needsUpdate = true;
}

// The sides of these two models mix torso weights with distant limb weights.
// Reduce the cross-pull on torso-dominated vertices, preserving the arm and leg
// surfaces themselves.
function repairLowerBodyWeights(mesh, id) {
  const bones = mesh.skeleton.bones;
  const name = (bone) => bone.name.replace(/^mixamorig:?/, '');
  const find = (key) => bones.findIndex((bone) => name(bone) === key);
  const hips = find('Hips');
  const left = find('LeftUpLeg');
  const knee = find('LeftLeg');
  if ([hips, left, knee].some((i) => i < 0)) return;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const bindPoint = (i) => mesh.worldToLocal(bones[i].getWorldPosition(new THREE.Vector3()));
  const pelvis = bindPoint(hips);
  const thigh = bindPoint(left);
  const thighHeight = thigh.y - bindPoint(knee).y;
  if (thighHeight <= 0) return;

  const spine = bones.map((bone) => /^Spine[12]?$/.test(name(bone)));
  const crossPull = bones.map((bone) => /^(Hips|(Left|Right)(UpLeg|Arm|Shoulder))$/.test(name(bone)));
  const waist = pelvis.y + 0.12 * thighHeight;
  const fullRepair = thigh.y - 0.18 * thighHeight;
  for (let v = 0; v < position.count; v++) {
    const y = position.getY(v);
    if (y >= waist) continue;
    let torso = 0;
    let crossWeight = 0;
    for (let slot = 0; slot < 4; slot++) {
      const i = skinIndex.getComponent(v, slot);
      const weight = skinWeight.getComponent(v, slot);
      if (spine[i]) torso += weight;
      else if (crossPull[i]) crossWeight += weight;
    }
    if (!torso || !crossWeight) continue;
    // Lula has a softer transition across the jacket and trousers.
    const torsoFactor = id === 'lula'
      ? 0.60 * THREE.MathUtils.smoothstep(torso, 0.05, 0.24)
      : THREE.MathUtils.smoothstep(torso, 0.18, 0.38);
    const repair = THREE.MathUtils.smoothstep(waist - y, 0, waist - fullRepair) * torsoFactor;
    if (!repair) continue;
    let moved = 0;
    for (let slot = 0; slot < 4; slot++) {
      const i = skinIndex.getComponent(v, slot);
      const weight = skinWeight.getComponent(v, slot);
      if (!crossPull[i]) continue;
      skinWeight.setComponent(v, slot, weight * (1 - repair));
      moved += weight - skinWeight.getComponent(v, slot);
    }
    for (let slot = 0; slot < 4; slot++) {
      if (!spine[skinIndex.getComponent(v, slot)]) continue;
      const weight = skinWeight.getComponent(v, slot);
      skinWeight.setComponent(v, slot, weight + moved * weight / torso);
    }
  }
  skinWeight.needsUpdate = true;
}

export class Character {
  // size: drawn bigger or smaller than HEIGHT (a model that came out shorter), visual only.
  constructor(gltf, { id, tint = null, extraClips = [], size = 1, mixamo = false } = {}) {
    this.flashSport = id === 'flash' && mixamo;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.model = gltf.scene;
    this.model.scale.setScalar(HEIGHT * size);
    this.tilt.add(this.model);

    this.model.traverse((o) => {
      if (o.isSkinnedMesh) {
        this.mesh = o;
        o.frustumCulled = false;
        o.castShadow = true;
        if (tint) {
          o.material = o.material.clone();
          o.material.color.multiply(new THREE.Color(tint));
        }
      }
    });
    if (this.mesh) {
      fixStrayWeights(this.mesh);
      // Tripo's Lula had broken waist weights; models rigged by Mixamo don't.
      if (id === 'lula' && !mixamo) repairLowerBodyWeights(this.mesh, id);
      // The outline is a sibling of the mesh so it shares the skeleton.
      this.outline = makeOutline(this.mesh, 0.006);
      this.mesh.parent.add(this.outline);
    }

    this.soles = this.mesh ? contactSamples(this.mesh, /Foot$|ToeBase$/) : [];
    const names = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
      'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
      'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
    this.b = {};
    for (const n of names) {
      const bone = boneByName(this.model, n);
      if (!bone) throw new Error(`Osso ${n} não encontrado no modelo`);
      this.b[n] = bone;
    }
    // Right hand's knuckles (index and little finger, or ring finger on models without one): the axis a gripped handle comes out along.
    this.knuckles = [boneByName(this.model, 'RightHandIndex1'), boneByName(this.model, 'RightHandPinky1') || boneByName(this.model, 'RightHandRing1')];
    this.bones = [];
    this.model.traverse((o) => { if (o.isBone) this.bones.push(o); });
    this.rest = this.bones.map((o) => [o.position.clone(), o.quaternion.clone(), o.scale.clone()]);
    this.retarget = this.makeRetarget();
    this.leftToe = boneByName(this.b.LeftFoot, 'LeftToeBase');
    this.ankles = [this.b.LeftFoot, this.b.RightFoot];
    this.footJoints = this.bones.filter(bone => /Foot$|ToeBase$/.test(bone.name)).map(bone => ({
      bone, rest: this.rest[this.bones.indexOf(bone)][1],
      free: THREE.MathUtils.degToRad(this.ankles.includes(bone) ? 55 : 45),
    }));

    // Rest joint positions in model space.
    this.model.updateMatrixWorld(true);
    const toModel = (bone) => this.model.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    this.restPos = {};
    for (const n of names) this.restPos[n] = toModel(this.b[n]);
    // Foot orientation relative to the model, to keep feet flat after leg IK.
    const mq = this.model.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.restFootQ = {
      LeftFoot: mq.clone().multiply(this.b.LeftFoot.getWorldQuaternion(new THREE.Quaternion())),
      RightFoot: mq.clone().multiply(this.b.RightFoot.getWorldQuaternion(new THREE.Quaternion())),
    };

    // Rest frame of each hand in model space (orientation, finger direction, thumb side),
    // used to turn the hands into a pistol grip (see gripPistol).
    this.handRest = {};
    for (const side of ['Right', 'Left']) {
      const hand = this.b[side + 'Hand'];
      const mid = boneByName(this.model, side + 'HandMiddle1'), thumb = boneByName(this.model, side + 'HandThumb1');
      if (!mid || !thumb) continue;
      const h = toModel(hand);
      const f = toModel(mid).sub(h).normalize();
      const t = toModel(thumb).sub(h);
      t.addScaledVector(f, -t.dot(f)).normalize();
      const q = mq.clone().multiply(hand.getWorldQuaternion(new THREE.Quaternion()));
      // Palm normal: fingers × thumb side points out of the back of the right hand.
      const palm = new THREE.Vector3().crossVectors(f, t).multiplyScalar(side === 'Right' ? -1 : 1);
      this.handRest[side] = { q, f, t, palmLocal: palm.applyQuaternion(q.clone().invert()) };
    }
    this.fingerBones = this.bones.filter((o) => /Hand(Thumb|Index|Middle|Ring|Pinky)\d/.test(o.name));
    this.fingerRest = new Map(this.fingerBones.map((b) => [b, b.quaternion.clone()])); // straight fingers
    if (this.fingerBones.length) this.buildGuardHands(id);
    // Upper arm -> forearm and forearm -> hand (in that order): rest rotation and the bone's own
    // axis (towards the next joint), for limitArmTwist.
    this.armTwist = [];
    for (const side of ['Left', 'Right']) {
      for (const [a, b] of [['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) {
        const arm = this.b[side + a], fore = this.b[side + b];
        const restQ = this.rest[this.bones.indexOf(arm)][1];
        this.armTwist.push({ arm, fore, restQ, restInv: restQ.clone().invert(), u: fore.position.clone().normalize() });
      }
    }

    // Clips are sampled directly (no AnimationMixer, which skips writes when it thinks a
    // value hasn't changed). Only rotations are used, so clips from another model with the
    // same Mixamo skeleton play correctly.
    this.clips = {};
    for (const clip of [...gltf.animations, ...extraClips]) this.addClip(clip);
  }

  // For a bone whose rest frame differs from the reference rig's, a clip rotation q (made for
  // the reference) becomes inv(O_parent) * q * O_self, where O is the accumulated offset
  // between the two rest frames. Bones already matching get no entry (no extra cost).
  makeRetarget() {
    if (!REF_REST) return null;
    const O = new Map(), out = new Map();
    let any = false;
    for (const b of this.bones) {
      const ref = REF_REST.get(b.name);
      const op = O.get(b.parent) || new THREE.Quaternion();
      if (!ref) { O.set(b, op.clone()); continue; }
      const o = ref.clone().invert().multiply(op).multiply(b.quaternion);
      O.set(b, o);
      const ip = op.clone().invert();
      if (2 * Math.acos(Math.min(1, Math.abs(o.w))) > 0.02 || 2 * Math.acos(Math.min(1, Math.abs(op.w))) > 0.02) {
        out.set(b, { ip, o });
        any = true;
      }
    }
    return any ? out : null;
  }

  addClip(clip) {
    const samplers = [];
    let hips = null;
    for (const track of clip.tracks) {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
      const bone = this.model.getObjectByName(nodeName);
      if (!bone) continue;
      if (propertyName === 'quaternion') samplers.push({ bone, interp: track.createInterpolant() });
      // Hips height comes from the clip too (crouching, falling). Other bones keep their own
      // lengths so clips work across characters.
      else if (propertyName === 'position' && bone === this.b.Hips) {
        const v = track.values, n = v.length / 3;
        // Clips in IN_PLACE travel forward; take that travel out (the game moves the fighter).
        const inPlace = IN_PLACE.has(clip.name);
        hips = {
          interp: track.createInterpolant(), x0: v[0], z0: v[2],
          dx: inPlace ? v[(n - 1) * 3] - v[0] : 0, dz: inPlace ? v[(n - 1) * 3 + 2] - v[2] : 0,
        };
      }
    }
    this.clips[clip.name] = { duration: clip.duration, samplers, hips, lift: CLIP_LIFT[clip.name] || 0 };
  }

  resetPose() {
    for (let i = 0; i < this.bones.length; i++) {
      const [p, q, s] = this.rest[i];
      this.bones[i].position.copy(p);
      this.bones[i].quaternion.copy(q);
      this.bones[i].scale.copy(s);
    }
  }

  // opts.lockXZ: keep the hips over the feet spot (no travel); opts.clampUp: never let the
  // hips rise above standing height (airborne clips, where the game already lifts the fighter).
  playClipAt(name, time, opts = null) {
    const clip = this.clips[name];
    if (!clip) return false;
    const t = Math.min(Math.max(time, 0), clip.duration);
    for (const { bone, interp } of clip.samplers) {
      // The ankle is still inverted when the thigh finishes its pivot.
      // Interpolate the two joints across their own stable keys.
      if (name === 'MA_Tkd_Jump_Spinning_Kick' && bone === this.b.LeftUpLeg && t > 2.08 && t < 2.29) {
        interpolateKeys(bone, interp, t, 2.08, 2.29);
      } else if (name === 'MA_Tkd_Jump_Spinning_Kick' && bone === this.b.LeftFoot && t > 2.14 && t < 2.38) {
        interpolateKeys(bone, interp, t, 2.14, 2.38);
      } else if (name === 'FA_BTwist_Kick' && bone === this.b.RightFoot && t > 0.50 && t < 0.69) {
        interpolateKeys(bone, interp, t, 0.50, 0.69);
      } else if (name === 'FA_BackFist_R' && bone === this.leftToe && t > 0.35 && t < 0.55) {
        interpolateKeys(bone, interp, t, 0.35, 0.55);
      } else if (name === 'FA_SpiningHookKick' && t > 0.53 && t < 0.65
          && (bone === this.b.LeftUpLeg || bone === this.b.LeftLeg || bone === this.b.LeftFoot)) {
        // Use the same stable keys for the whole kicking leg as the heel extends.
        interpolateKeys(bone, interp, t, 0.53, 0.65);
      } else {
        bone.quaternion.fromArray(interp.evaluate(t));
      }
      // Replace the inverted landing with the ankle orientation from the
      // start of the landing. Ease in after contact so the kick is unchanged.
      if (name === 'Flip_Kick_Back' && bone === this.b.RightFoot && t > 1.50) {
        _q1.fromArray(interp.evaluate(1.50));
        bone.quaternion.slerp(_q1, THREE.MathUtils.smoothstep(t, 1.50, 1.83));
      }
      const r = this.retarget?.get(bone);
      if (r) bone.quaternion.premultiply(r.ip).multiply(r.o);
    }
    const h = clip.hips;
    if (h) {
      const v = h.interp.evaluate(t);
      const k = clip.duration > 0 ? t / clip.duration : 0;
      const rest = this.rest[this.bones.indexOf(this.b.Hips)][0];
      // The clip's hips height is for the reference rig's legs: adjusted to this model's, so the
      // feet stay on the floor (shorter legs used to float, longer ones to sink). Fully standing,
      // less and less as the hips go down: a body lying on the floor does not rest on its legs.
      const stand = REF_HIPS > 0 ? Math.min(1, Math.max(0, v[1] / REF_HIPS)) : 0;
      // opts.hipsOf: thrown over the shoulder, the body follows the thrower's legs, not its own.
      const y = clip.lift + v[1] + ((opts?.hipsOf ?? rest.y) - REF_HIPS) * stand * stand;
      // Keep the clip's sway around the rest spot, minus its overall drift.
      this.b.Hips.position.set(rest.x + (v[0] - h.x0 - h.dx * k), y, rest.z + (v[2] - h.z0 - h.dz * k));
      if (opts?.lockXZ) { this.b.Hips.position.x = rest.x; this.b.Hips.position.z = rest.z; }
      // Paired clips (throws): positions relative to a point of another clip (the thrower's
      // hips at the grab), so two characters standing at the same spot line up as authored.
      if (opts?.anchorClip) {
        const ac = this.clips[opts.anchorClip]?.hips;
        if (ac) {
          const a = ac.interp.evaluate(opts.anchorAt).slice();
          this.b.Hips.position.x = rest.x + (v[0] - a[0]);
          this.b.Hips.position.z = rest.z + (v[2] - a[2]);
        }
      }
      if (opts?.clampUp) this.b.Hips.position.y = Math.min(y, rest.y);
      // opts.hipDy: lowers (or raises) the clip's hips (model units), for clips whose standing
      // height came out off (Quaternius' UAL Roll stands about 0.24 too high).
      if (opts?.hipDy) this.b.Hips.position.y += opts.hipDy;
      // opts.minHip: never lower than this fraction of the standing hips height (low kicks).
      if (opts?.minHip) this.b.Hips.position.y = Math.max(this.b.Hips.position.y, rest.y * opts.minHip);
    }
    this.limitArmTwist();
    return true;
  }

  // Some clips (Flash's own dance, guard and defeat) roll the upper arm up to 180 degrees
  // around itself and roll the forearm back: the hand ends up right, but the upper arm's skin
  // twists like a candy wrapper. Twist beyond the limit moves down to the next bone (upper
  // arm -> forearm -> hand), which leaves the elbow, forearm and hand exactly where they were.
  limitArmTwist(limit = 1.05) {
    for (const { arm, fore, restQ, restInv, u } of this.armTwist) {
      const d = _q1.copy(restInv).multiply(arm.quaternion);          // rotation from rest
      const sTw = d.x * u.x + d.y * u.y + d.z * u.z;
      let ang = 2 * Math.atan2(sTw, d.w);                             // signed twist about u
      if (ang > Math.PI) ang -= 2 * Math.PI; else if (ang < -Math.PI) ang += 2 * Math.PI;
      if (Math.abs(ang) <= limit) continue;
      const keep = Math.sign(ang) * limit;
      // d = swing * twist; keep the swing and only part of the twist on the upper arm.
      const swing = d.multiply(_q2.setFromAxisAngle(u, -ang));
      arm.quaternion.copy(restQ).multiply(swing).multiply(_q2.setFromAxisAngle(u, keep));
      fore.quaternion.premultiply(_q3.setFromAxisAngle(u, ang - keep));
    }
  }

  playUpper(name, time) {
    const clip = this.clips[name];
    if (!clip) return;
    if (!this.upperSet) {
      this.upperSet = new Set();
      this.b.Spine1.traverse((o) => { if (o.isBone) this.upperSet.add(o); });
    }
    const t = Math.min(Math.max(time, 0), clip.duration);
    const sample = (bone) => {
      const s = clip.samplers.find((x) => x.bone === bone);
      if (!s) return null;
      const q = new THREE.Quaternion().fromArray(s.interp.evaluate(t));
      const r = this.retarget?.get(bone);
      if (r) q.premultiply(r.ip).multiply(r.o);
      return q;
    };
    for (const { bone, interp } of clip.samplers) {
      if (!this.upperSet.has(bone)) continue;
      bone.quaternion.fromArray(interp.evaluate(t));
      const r = this.retarget?.get(bone);
      if (r) bone.quaternion.premultiply(r.ip).multiply(r.o);
    }
    // The torso keeps the orientation it has in the upper clip (not turned with these hips):
    // Spine = inv(hips now) * hips in the upper clip * Spine in the upper clip.
    const hq = sample(this.b.Hips), sq = sample(this.b.Spine);
    if (hq && sq) this.b.Spine.quaternion.copy(this.b.Hips.quaternion.clone().invert().multiply(hq).multiply(sq));
  }

  // Keep the chest orientation of the punch, but share its rotation relative
  // to the bind pose across the three joints instead of bending at the waist.
  balancePunch(extension) {
    const spine = [this.b.Spine, this.b.Spine1, this.b.Spine2];
    const bind = spine.map(b => this.rest[this.bones.indexOf(b)][1]);
    const product = qs => qs.reduce((q, next) => q.multiply(next), new THREE.Quaternion());
    const delta = product(spine.map(b => b.quaternion)).multiply(product(bind).invert());
    const neutral = new THREE.Quaternion(), parent = new THREE.Quaternion();
    for (let i = 0; i < spine.length; i++) {
      neutral.multiply(bind[i]);
      const desired = new THREE.Quaternion().slerp(delta, (i + 1) / 3).multiply(neutral);
      spine[i].quaternion.copy(parent.invert()).multiply(desired);
      parent.copy(desired);
    }
    // The Sport rig carries the punching shoulder higher. Aim the existing
    // right arm down during extension, retaining its length and elbow bend.
    if (this.flashSport && extension > 0) {
      const hand = this.handWorld('Right');
      const target = hand.clone();
      target.y -= extension * 0.135;
      aim(this.b.RightArm, hand, target);
    }
    this.limitArmTwist();
  }

  // Standing hips height (the units of the hips bone), see playClipAt.
  get hipsHeight() { return this.rest[this.bones.indexOf(this.b.Hips)][0].y; }

  hasClip(name) { return !!this.clips[name]; }

  // Build a complete fist from the bind pose. Clip fingers may already be bent.
  buildGuardHands(id) {
    this.guardHands = new Map();
    const limits = [88, 100, 76];
    const thumbLimits = [62, 55, 55];
    for (const bone of this.fingerBones) {
      const [, side, digit, joint] = bone.name.match(/(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([1-4])/);
      const hand = this.handRest[side];
      const next = bone.children.find(child => child.isBone);
      if (!hand || !next || joint === '4') continue;
      const palm = hand.palmLocal.clone().applyQuaternion(this.b[side + 'Hand'].getWorldQuaternion(new THREE.Quaternion()));
      const direction = next.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
      const thumb = digit === 'Thumb';
      const across = new THREE.Vector3().crossVectors(palm, direction).normalize();
      const opposition = 1;
      const target = thumb ? palm.addScaledVector(across, side === 'Right' ? opposition : -opposition) : palm;
      const axis = direction.cross(target).normalize().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert());
      const thumbBend = [42, 35, 28];
      const bend = (thumb ? thumbBend : [70, 88, 55])[joint - 1];
      const rotation = bone.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, bend * Math.PI / 180));
      const limit = (thumb ? thumbLimits : limits)[joint - 1] * Math.PI / 180;
      this.guardHands.set(bone, { rotation, limit });
    }
  }

  shapeHands(fists) {
    for (const [bone, { rotation, limit }] of this.guardHands) {
      if (fists) bone.quaternion.copy(rotation);
      const rest = this.fingerRest.get(bone);
      const angle = rest.angleTo(bone.quaternion);
      if (angle > limit) bone.quaternion.slerp(rest, 1 - limit / angle);
    }
  }

  // Close the hands: finger rotations taken from a clip where the fighter makes fists.
  makeFists(clipName = 'box_01', time = 1.5) {
    const clip = this.clips[clipName];
    if (!clip) return;
    for (const { bone, interp } of clip.samplers) {
      if (!this.fingerBones.includes(bone)) continue;
      bone.quaternion.fromArray(interp.evaluate(time));
      const r = this.retarget?.get(bone);
      if (r) bone.quaternion.premultiply(r.ip).multiply(r.o);
    }
  }

  // Pistol grip: right hand with the fingers forward, thumb up and palm inward; the left hand
  // wraps around it from the side. Directions are in model space (+Z forward, +Y up).
  gripPistol(weight = 1) {
    const mq = this.model.getWorldQuaternion(new THREE.Quaternion());
    for (const side of ['Right', 'Left']) {
      const R = this.handRest[side];
      if (!R) continue;
      const f = side === 'Right' ? GRIP_R : GRIP_L;
      const D = basisQ(f, _UP).multiply(basisQ(R.f, R.t).invert());
      const hand = this.b[side + 'Hand'];
      const target = mq.clone().multiply(D).multiply(R.q);
      const blended = hand.getWorldQuaternion(new THREE.Quaternion()).slerp(target, weight);
      setWorldQuaternion(hand, blended);
      // The imported fingers are already curled. Start from the bind pose
      // so gripping the prop does not bend each knuckle a second time.
      for (const [bone, rest] of this.fingerRest) {
        if (bone.name.includes(side + 'Hand')) bone.quaternion.copy(rest);
      }
      this.curlFingers(side);
    }
    if (weight < 1 && this.guardHands) {
      for (const [bone, { rotation }] of this.guardHands) bone.quaternion.slerp(rotation, 1 - weight);
    }
  }

  // Close one hand around a grip: every finger joint bends towards the palm.
  curlFingers(side, amount = 1, only = null) {
    const R = this.handRest[side];
    if (!R) return;
    const hand = this.b[side + 'Hand'];
    const palm = R.palmLocal.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), axis = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const bone of this.fingerBones) {
      if (!bone.name.includes(side + 'Hand') || (only && !only.test(bone.name))) continue;
      const child = bone.children.find((c) => c.isBone);
      if (!child) continue;
      const thumb = bone.name.includes('Thumb');
      bone.getWorldPosition(p0); child.getWorldPosition(p1);
      axis.crossVectors(p1.sub(p0).normalize(), palm);
      if (axis.lengthSq() < 1e-6) continue;
      q.setFromAxisAngle(axis.normalize(), amount * (thumb ? 0.55 : 1.25));
      setWorldQuaternion(bone, q.multiply(bone.getWorldQuaternion(new THREE.Quaternion())));
    }
  }

  // A joint pinched at the right fingertips: returns the pinch point and the direction it sticks
  // out (out of the back of the hand, so with the hand at the mouth the filter is on the lips).
  jointTransform(pinch, dir) {
    const R = this.handRest.Right;
    if (!R) return false;
    const hand = this.b.RightHand;
    const hq = hand.getWorldQuaternion(new THREE.Quaternion());
    dir.copy(R.palmLocal).applyQuaternion(hq).normalize().negate();
    const m1 = this._mid1 ||= this.bones.find((b) => /RightHandIndex2$/.test(b.name));
    if (m1) m1.getWorldPosition(pinch);
    else hand.getWorldPosition(pinch);
    return true;
  }

  phoneTransform(pos, quat) {
    const rest = this.handRest.Right;
    if (!rest) return false;
    const hand = this.b.RightHand;
    const handRotation = hand.getWorldQuaternion(new THREE.Quaternion());
    const palm = rest.palmLocal.clone().applyQuaternion(handRotation);
    const fingers = rest.f.clone().applyQuaternion(rest.q.clone().invert()).applyQuaternion(handRotation);
    quat.copy(basisQ(palm, fingers));
    hand.getWorldPosition(pos).addScaledVector(fingers, 0.10).addScaledVector(palm, 0.025);
    return true;
  }

  // Where the pistol sits in the right hand (world space), or null.
  pistolTransform(pos, quat) {
    if (!this.handRest.Right) return false;
    const mq = this.model.getWorldQuaternion(new THREE.Quaternion());
    const fwd = GRIP_R.clone().applyQuaternion(mq), up = _UP.clone().applyQuaternion(mq);
    quat.copy(mq).multiply(basisQ(GRIP_R, _UP));
    this.b.RightHand.getWorldPosition(pos).addScaledVector(fwd, 0.075).addScaledVector(up, 0.03);
    return true;
  }

  // Model space → world.
  mw(x, y, z, out = new THREE.Vector3()) {
    return this.model.localToWorld(out.set(x, y, z));
  }
  mdir(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyQuaternion(this.model.getWorldQuaternion(_q1)).normalize();
  }

  rotateModelSpace(bone, pitch, yaw, roll) {
    if (!pitch && !yaw && !roll) return;
    const mq = this.model.getWorldQuaternion(new THREE.Quaternion());
    const r = new THREE.Quaternion().setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
    const w = mq.clone().multiply(r).multiply(mq.clone().invert());
    bone.getWorldQuaternion(_q2);
    setWorldQuaternion(bone, w.multiply(_q2));
  }

  // The push-up clip has floating palms on rigs with shorter arms. Align
  // both palms to the same plane as the toes before shifting to floor level.
  plantHands(time) {
    // Pitch the trunk through the downstroke so the arms can reach the
    // floor even on the Sport skin without stretching the skeleton.
    this.tilt.rotation.x = 0.11 + 0.4 * (time - 0.54);
    this.root.updateMatrixWorld(true);
    const floor = contactHeight(this, this.soles);
    this.palms ??= {
      Left: contactSamples(this.mesh, /LeftHand/),
      Right: contactSamples(this.mesh, /RightHand/),
    };
    for (const side of ['Left', 'Right']) {
      const hand = this.b[side + 'Hand'];
      const rest = this.handRest[side];
      if (!rest || !this.palms[side].length) continue;
      const forward = rest.f.clone().applyQuaternion(rest.q.clone().invert());
      const wrist = basisQ(this.mdir(0, -0.1, 1), this.mdir(0, -1, 0))
        .multiply(basisQ(forward, rest.palmLocal).invert());
      setWorldQuaternion(hand, wrist);
      const target = hand.getWorldPosition(new THREE.Vector3());
      target.y += floor - contactHeight(this, this.palms[side]);
      const pole = this.mdir(side === 'Left' ? 1 : -1, 0.45, -0.8);
      twoBoneIK(this.b[side + 'Arm'], this.b[side + 'ForeArm'], hand, target, pole);
      setWorldQuaternion(hand, wrist);
    }
  }

  keepBoxingGuard(side, strength) {
    this.root.updateMatrixWorld(true);
    const arm = this.b[side + 'Arm'], elbow = this.b[side + 'ForeArm'], hand = this.b[side + 'Hand'];
    const jaw = this.model.worldToLocal(this.b.Head.getWorldPosition(new THREE.Vector3()));
    const sign = side === 'Left' ? 1 : -1;
    const target = this.mw(jaw.x + sign * 0.115, jaw.y - 0.075, jaw.z + 0.14);
    const wrist = hand.getWorldQuaternion(new THREE.Quaternion());
    const palm = hand.getWorldPosition(new THREE.Vector3()).lerp(target, strength);
    const pole = elbow.getWorldPosition(new THREE.Vector3()).sub(arm.getWorldPosition(new THREE.Vector3()));
    twoBoneIK(arm, elbow, hand, palm, pole);
    setWorldQuaternion(hand, wrist);
    this.limitArmTwist();
  }

  // Apply a pose (see poses.js). Call after setting root position/rotation.
  // Inside one action the pose is shown exactly (crisp punches). When the action changes
  // (P.key) the old pose crossfades into the new one over P.blend seconds, so nothing pops.
  // The old pose keeps the motion it had (each joint keeps turning the way it was turning,
  // slowing down quickly), so a punch cancelled into a kick flows instead of stopping dead
  // for a frame and then snapping (a simple form of "inertialization").
  // Bones moved after applyPose (toque.js): the next transition starts from what was really drawn.
  keepShown(bones) {
    for (const o of bones) { const i = this.blendObjs?.indexOf(o); if (i >= 0) this.shown[i][0].copy(o.quaternion); }
  }

  applyPose(P, dt = 1 / 60) {
    this.solvePose(P, false);
    const objs = this.blendObjs || (this.blendObjs = [this.tilt, this.model, ...this.bones]);
    if (!this.shown) {
      this.shown = objs.map((o) => [o.quaternion.clone(), o.position.clone()]);
      this.last = objs.map((o) => [o.quaternion.clone(), o.position.clone()]);
      this.key = P.key;
      supportFeet(this, P);
      this.root.updateMatrixWorld(true);
      return;
    }
    // A new action, or the same one restarting (a second hit while already reeling).
    const restarted = P.key === this.key && P.t != null && this.lastT != null && P.t + 0.5 < this.lastT;
    if (P.key !== this.key || restarted) {
      const cancel = P.cancelBlend && typeof this.key === 'string' && this.key.startsWith('attack:');
      this.key = P.key;
      this.from = this.shown.map(([q, p]) => [q.clone(), p.clone()]);
      // Motion of each joint over the last displayed frame (per 1/60 s), capped so a hit-stop
      // shake or a somersault doesn't get flung around.
      // Not into a hit reaction or a block: an impact should snap, not coast.
      const snap = typeof P.key === 'string' && (P.key.startsWith('hit') || P.key.startsWith('block') || P.key === 'fall');
      const per = this.lastDt > 0 && !snap ? (1 / 60) / this.lastDt : 0;
      this.fromVel = this.shown.map(([q, p], i) => {
        const [lq, lp] = this.last[i];
        const dq = _q1.copy(lq).invert().premultiply(q); // dq * last = shown
        if (dq.w < 0) { dq.x = -dq.x; dq.y = -dq.y; dq.z = -dq.z; dq.w = -dq.w; }
        const ang = 2 * Math.acos(Math.min(1, dq.w)) * per;
        const vq = ang > 1e-5 ? new THREE.Quaternion().slerpQuaternions(IDQ, dq, Math.min(per, INERTIA_MAX_TURN / (ang / per)))
          : new THREE.Quaternion();
        const vp = new THREE.Vector3().subVectors(p, lp).multiplyScalar(per);
        if (vp.length() > INERTIA_MAX_MOVE) vp.setLength(INERTIA_MAX_MOVE);
        return [vq, vp];
      });
      this.fadeT = 0;
      this.fadeDur = Math.max(P.blend ?? 0.1, cancel ? P.cancelBlend : 0);
    }
    this.lastT = P.t;
    this.lastDt = dt;
    let w = 1;
    if (this.from) {
      this.fadeT += dt;
      const k = this.fadeT / this.fadeDur;
      if (k >= 1) { this.from = null; this.fromVel = null; }
      else {
        w = k * k * (3 - 2 * k);
        // Let the old pose coast on, its speed dying away (INERTIA_DECAY per 1/60 s).
        const s = Math.pow(INERTIA_DECAY, this.fadeT * 60) * dt * 60;
        if (s > 1e-3) {
          for (let i = 0; i < this.from.length; i++) {
            const [vq, vp] = this.fromVel[i];
            const [fq, fp] = this.from[i];
            fq.premultiply(_q2.copy(IDQ).slerp(vq, s));
            fp.addScaledVector(vp, s);
          }
        }
      }
    }
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i], [sq, sp] = this.shown[i];
      this.last[i][0].copy(sq); this.last[i][1].copy(sp);
      if (this.from) {
        const [fq, fp] = this.from[i];
        sq.copy(fq).slerp(o.quaternion, w);
        sp.copy(fp).lerp(o.position, w);
        o.quaternion.copy(sq);
        o.position.copy(sp);
      } else {
        sq.copy(o.quaternion);
        sp.copy(o.position);
      }
    }
    // Smooth single-frame ankle snaps, including transitions into low kicks.
    // Keep the displayed pose in the blend history for the next move.
    for (const ankle of this.ankles) {
      const i = objs.indexOf(ankle);
      const prev = this.last[i][0];
      const delta = prev.angleTo(ankle.quaternion);
      const step = Math.max(0, dt) * 11 * Math.PI;
      if (delta > step) {
        ankle.quaternion.slerp(prev, 1 - step / delta);
        this.shown[i][0].copy(ankle.quaternion);
      }
    }
    if (this.guardHands) {
      // Bound per-frame motion after inertial blending, including interrupted punches.
      for (const [bone, { limit }] of this.guardHands) {
        const i = objs.indexOf(bone);
        if (i < 0) continue;
        const rest = this.fingerRest.get(bone);
        const angle = rest.angleTo(bone.quaternion);
        if (!P.hand && angle > limit) bone.quaternion.slerp(rest, 1 - limit / angle);
        const prev = this.last[i][0];
        const delta = prev.angleTo(bone.quaternion);
        const step = Math.max(0, dt) * 10 * Math.PI;
        if (delta > step) bone.quaternion.slerp(prev, 1 - step / delta);
        this.shown[i][0].copy(bone.quaternion);
      }
    }
    supportFeet(this, P);
    this.root.updateMatrixWorld(true);
  }

  solvePose(P, support = true) {
    this.resetPose();
    // body = [pitch, yaw, roll, lift, pivotHeight] in radians / metres.
    const pivot = P.body[4] || 0;
    this.tilt.rotation.set(P.body[0], P.body[1], P.body[2]);
    this.tilt.position.set(0, pivot + (P.body[3] || 0), 0);
    this.model.position.set(0, -pivot, 0);
    if (P.transition) {
      const { source, weight } = P.transition;
      this.playClipAt(source.clip, source.clipTime, source);
      const from = this.transitionRotations ||= this.bones.map(() => new THREE.Quaternion());
      this.bones.forEach((bone, i) => from[i].copy(bone.quaternion));
      const hips = this.b.Hips.position.clone();
      this.resetPose();
      this.playClipAt(P.clip, P.clipTime, P);
      this.bones.forEach((bone, i) => bone.quaternion.slerp(from[i], 1 - weight));
      this.b.Hips.position.lerp(hips, 1 - weight);
    } else if (P.clip) this.playClipAt(P.clip, P.clipTime, P);
    // Layered clip: the upper body (spine, arms, head) from another clip on top of the legs of
    // the main one (e.g. a punch thrown from a crouch). P.upper = [clip, time].
    if (P.clip && P.upper) this.playUpper(P.upper[0], P.upper[1]);
    this.root.updateMatrixWorld(true);
    // Play the clip turned around (P.clipYaw): the hips turn and their sway is mirrored.
    // Done on the hips bone (not the whole model) so blending in and out stays smooth.
    if (P.clip && P.clipYaw) {
      const hb = this.b.Hips, rh = this.restPos.Hips;
      const lp = this.model.worldToLocal(hb.getWorldPosition(new THREE.Vector3()));
      lp.x = 2 * rh.x - lp.x; lp.z = 2 * rh.z - lp.z;
      hb.position.copy(hb.parent.worldToLocal(this.model.localToWorld(lp)));
      hb.updateMatrixWorld(true);
      this.rotateModelSpace(hb, 0, P.clipYaw, 0);
    }

    // Paired clips are authored facing sideways: turn the whole clip (hips position around the
    // standing spot, and orientation) by P.clipRot.
    if (P.clip && P.clipRot) {
      const hb = this.b.Hips, rh = this.restPos.Hips;
      const lp = this.model.worldToLocal(hb.getWorldPosition(new THREE.Vector3()));
      const dx = lp.x - rh.x, dz = lp.z - rh.z, c = Math.cos(P.clipRot), s = Math.sin(P.clipRot);
      lp.x = rh.x + dx * c + dz * s; lp.z = rh.z - dx * s + dz * c;
      hb.position.copy(hb.parent.worldToLocal(this.model.localToWorld(lp)));
      hb.updateMatrixWorld(true);
      this.rotateModelSpace(hb, 0, P.clipRot, 0);
    }

    // Feet planted where the clip puts them (legs then bend with IK when the hips move).
    let clipFeet = null;
    if (P.clip && P.legsIK) {
      const mq = this.model.getWorldQuaternion(new THREE.Quaternion()).invert();
      clipFeet = {};
      for (const n of ['LeftFoot', 'RightFoot']) {
        clipFeet[n] = {
          p: this.model.worldToLocal(this.b[n].getWorldPosition(new THREE.Vector3())),
          q: mq.clone().multiply(this.b[n].getWorldQuaternion(new THREE.Quaternion())),
        };
      }
    }

    const rp = this.restPos;
    const hip = P.hip;
    // Hips offset.
    const hb = this.b.Hips;
    // Offset from the clip's hips position (or the rest position without a clip).
    hb.updateMatrixWorld(true);
    const base = P.clip ? this.model.worldToLocal(hb.getWorldPosition(new THREE.Vector3())) : rp.Hips;
    const target = this.mw(base.x + hip[0], base.y + hip[1], base.z + hip[2]);
    hb.position.copy(hb.parent.worldToLocal(target));
    hb.updateMatrixWorld(true);
    if (P.hipRot) this.rotateModelSpace(hb, P.hipRot[0], P.hipRot[1], P.hipRot[2]);

    // Spine, spread over three bones; then neck/head.
    const [sp, sy, sr] = P.spine;
    for (const n of ['Spine', 'Spine1', 'Spine2']) this.rotateModelSpace(this.b[n], sp / 3, sy / 3, sr / 3);
    this.rotateModelSpace(this.b.Head, P.head[0], P.head[1], 0);

    if (P.balancePunch) this.balancePunch(P.punchExtension);
    if (P.boxingGuard) this.keepBoxingGuard(P.boxingGuard, P.guardStrength);
    if (P.clip && !P.armsIK) {
      // Arms come from the clip.
    } else {
      const lh = P.lh, rh = P.rh;
      // Hand targets are offsets from the shoulders: their rest position moved with the hips,
      // or (P.armsFromShoulder) where the clip put them, for clips that lower the body a lot.
      let sl, sr;
      if (P.armsFromShoulder) {
        this.root.updateMatrixWorld(true);
        sl = this.model.worldToLocal(this.b.LeftArm.getWorldPosition(new THREE.Vector3()));
        sr = this.model.worldToLocal(this.b.RightArm.getWorldPosition(new THREE.Vector3()));
      } else {
        sl = { x: rp.LeftArm.x + hip[0], y: rp.LeftArm.y + hip[1], z: rp.LeftArm.z + hip[2] };
        sr = { x: rp.RightArm.x + hip[0], y: rp.RightArm.y + hip[1], z: rp.RightArm.z + hip[2] };
      }
      twoBoneIK(this.b.LeftArm, this.b.LeftForeArm, this.b.LeftHand,
        this.mw(sl.x + lh[0], sl.y + lh[1], sl.z + lh[2]), this.mdir(0.5, -1, -0.6));
      twoBoneIK(this.b.RightArm, this.b.RightForeArm, this.b.RightHand,
        this.mw(sr.x + rh[0], sr.y + rh[1], sr.z + rh[2]), this.mdir(-0.5, -1, -0.6));
    }

    // The standing guard solves its arm targets after the clip blend.
    // Ease into those targets from the takedown, including the wrists.
    if (P.transition && P.armsIK) {
      for (const name of ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand']) {
        const bone = this.b[name];
        const start = this.transitionRotations[this.bones.indexOf(bone)];
        bone.quaternion.slerp(start, 1 - P.transition.weight);
      }
      this.root.updateMatrixWorld(true);
    }

    if (P.balanceGuardArms) this.limitArmTwist();
    if (P.sip > 0) {
      const hand = this.b.RightHand;
      const wristRotation = hand.getWorldQuaternion(new THREE.Quaternion());
      const mouth = this.b.Head.getWorldPosition(new THREE.Vector3())
        .addScaledVector(this.mdir(0, -0.32, 1), 0.12);
      const canCenter = mouth.addScaledVector(this.mdir(0, 0.4, -1), -0.12);
      const target = hand.getWorldPosition(new THREE.Vector3()).lerp(canCenter, P.sip);
      twoBoneIK(this.b.RightArm, this.b.RightForeArm, hand, target, this.mdir(-0.5, -1, -0.6));
      setWorldQuaternion(hand, wristRotation);
      this.limitArmTwist();
    }
    if (P.grip) this.gripPistol(Number(P.grip));
    // Hand poses (see OPEN_HANDS). Held props, the pistol grip and Lula's "L" shape their own hands.
    if (P.lHand) {
      // The "L" hand (Lula's FAZ O L!): thumb and index straight, the other fingers closed.
      for (const [bone, q] of this.fingerRest) bone.quaternion.copy(q);
      this.root.updateMatrixWorld(true);
      this.curlFingers('Left', 1.4, /Middle|Ring|Pinky/); this.curlFingers('Right', 1.4, /Middle|Ring|Pinky/);
    } else if (this.guardHands?.size && P.closeFist != null) {
      for (const [bone, { rotation }] of this.guardHands) {
        bone.quaternion.copy(this.fingerRest.get(bone)).slerp(rotation, P.closeFist);
      }
    } else if (this.guardHands?.size && (!P.hand || P.hand === 'phone') && !P.grip) {
      const mode = P.hands || (P.fists ? 'fist' : OPEN_HANDS.test(P.clip || '') ? 'open' : 'fist');
      if (mode === 'open') {
        for (const [bone, q] of this.fingerRest) bone.quaternion.copy(q);
        this.root.updateMatrixWorld(true);
        this.curlFingers('Left', 0.3); this.curlFingers('Right', 0.3);
      } else this.shapeHands(mode === 'fist');
      if (P.fists) {
        // Procedural guards: keep the wrists nearly straight behind the fists.
        for (const hand of [this.b.LeftHand, this.b.RightHand]) {
          const rest = this.rest[this.bones.indexOf(hand)][1];
          const bend = rest.angleTo(hand.quaternion);
          const maxBend = Math.PI / 6;
          if (bend > maxBend) hand.quaternion.slerp(rest, 1 - maxBend / bend);
        }
      }
    } else if (P.fists && !P.hand) { this.root.updateMatrixWorld(true); this.curlFingers('Left', 1.4); this.curlFingers('Right', 1.4); }

    if (P.plantSoles) {
      // The mirrored cross has reversed ankle and toe axes. Use the stance
      // width of the clip, with both soles planted at their bind height.
      const mq = this.model.getWorldQuaternion(new THREE.Quaternion());
      for (const side of ['Left', 'Right']) {
        const foot = this.b[side + 'Foot'], shin = this.b[side + 'Leg'], thigh = this.b[side + 'UpLeg'];
        const target = this.model.worldToLocal(foot.getWorldPosition(new THREE.Vector3()));
        target.y = rp[side + 'Foot'].y;
        const pole = shin.getWorldPosition(new THREE.Vector3()).sub(thigh.getWorldPosition(new THREE.Vector3()));
        twoBoneIK(thigh, shin, foot, this.model.localToWorld(target), pole);
        const yaw = side === 'Left' ? 0.15 : -0.15;
        const rotation = mq.clone().multiply(_q1.setFromAxisAngle(_UP, yaw));
        setWorldQuaternion(foot, rotation.multiply(this.restFootQ[side + 'Foot']));
        const toe = boneByName(foot, side + 'ToeBase');
        if (toe) toe.quaternion.copy(this.rest[this.bones.indexOf(toe)][1]);
      }
    } else if (!P.clip || P.legsIK) {
      const lf = P.lf, rf = P.rf;
      const baseL = clipFeet ? clipFeet.LeftFoot.p : rp.LeftFoot, baseR = clipFeet ? clipFeet.RightFoot.p : rp.RightFoot;
      twoBoneIK(this.b.LeftUpLeg, this.b.LeftLeg, this.b.LeftFoot,
        this.mw(baseL.x + lf[0], baseL.y + lf[1], baseL.z + lf[2]),
        this.mdir(0.15, 0, 1));
      // The supporting knee must keep the original crouch direction. Forcing
      // it straight ahead while the foot points out twists the planted ankle.
      const knee = clipFeet ? this.b.RightLeg.getWorldPosition(new THREE.Vector3())
        .sub(this.b.RightUpLeg.getWorldPosition(new THREE.Vector3())) : this.mdir(-0.15, 0, 1);
      twoBoneIK(this.b.RightUpLeg, this.b.RightLeg, this.b.RightFoot,
        this.mw(baseR.x + rf[0], baseR.y + rf[1], baseR.z + rf[2]),
        knee);
      const mq = this.model.getWorldQuaternion(new THREE.Quaternion());
      for (const n of ['LeftFoot', 'RightFoot']) {
        const fq = clipFeet ? clipFeet[n].q : this.restFootQ[n];
        // Toes tip up a little while the foot is in the air (P.toe = [left, right]).
        const toe = P.toe ? P.toe[n === 'LeftFoot' ? 0 : 1] : 0;
        const tq = mq.clone();
        if (toe) tq.multiply(_q1.setFromAxisAngle(_v1.set(1, 0, 0), -toe));
        setWorldQuaternion(this.b[n], tq.multiply(fq));
      }
    }
    // Ease into deep bends instead of folding the shoe onto the shin.
    // Leave ordinary ankle motion and the direction of the kick intact.
    const range = Math.PI / 9;
    for (const joint of this.footJoints) {
      const { bone, rest, free } = joint;
      const angle = bone.quaternion.angleTo(rest);
      joint.inputAngle = angle;
      if (angle > free) {
        const bend = free + range * Math.tanh((angle - free) / range);
        bone.quaternion.slerp(rest, 1 - bend / angle);
      }
    }
    if (P.plantHands) this.plantHands(P.clipTime);
    if (support) supportFeet(this, P);
  }

  // White flash when hit (k = 0..1).
  setFlash(k) {
    const mat = this.mesh?.material;
    if (!mat || !mat.emissive || this.flashK === k) return;
    this.flashK = k;
    mat.emissive.setRGB(k, k, k);
    mat.emissiveIntensity = k ? 0.8 : 1;
  }

  handWorld(side = 'Right', out = new THREE.Vector3()) {
    return this.b[side + 'Hand'].getWorldPosition(out);
  }
}
