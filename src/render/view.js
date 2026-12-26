import { prepareCartoon } from './cartoon.js';
// Draws a game state: fighters, projectiles, effects and camera. Read-only on the sim.
import * as THREE from 'three';
import { Character, loadGLTF, setReferenceRig } from './character.js';
import { ADIANTA } from '../sim/alcance.js';
import { poseFor } from './poses.js';
import { Arena } from './scene.js';
import { contactPoint, stopAtBody } from './toque.js';
import { backOff } from './recuo.js';
import { standOnFoot } from './apoio.js';
import { Effects, Aura, Trail } from './effects.js';
import { shadowTexture, loadImage } from './textures.js';
import { CHARACTERS, lookOf } from '../sim/moves.js';
import { hurtbox, attackBox } from '../sim/game.js';
import { moveActive } from '../sim/fighter.js';
import { projectileBox } from '../sim/projectile.js';

const FACE_ANGLE = 1.15; // radians: side-on, turned a little towards the camera
const TRAIL_COLORS = { hotmonster: 0xff7a1a, flash: 0xffe14a, genildo: 0x3da5ff, anderon: 0xff3d6e, hgl: 0xff9a2e, davidson: 0x5fd35f, trump: 0xff3b3b, lula: 0x2fd35a, hallsmonster: 0xb8742a, gustavo: 0x2fbf3a, arthur: 0xffd400, kazaa: 0x39ff6a, jorge: 0xff5a1a };
const LIMBS = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
const FLIP_FRAMES = 30; // frames the forward-jump somersault takes

// The K.O. that ends the match: played in slow motion with the camera zoomed in.
// The limb reaches the opponent a few frames after the first active one in many clips: those are drawn that much ahead at
// the blow (ADIANTA, measured by tools/golpes/contato.mjs) and settle back by the end of the move.
function noToque(f, sf) {
  const k = f.st === 'attack' && ADIANTA[f.char]?.[f.mv];
  if (!k) return sf;
  const m = CHARACTERS[f.char].moves[f.mv], fim = m.startup + m.active + m.recovery;
  return sf <= m.startup ? sf * (m.startup + k) / m.startup : Math.min(fim, m.startup + k + (sf - m.startup) * (fim - m.startup - k) / (fim - m.startup));
}

export function isFinalKO(g) {
  const w = g.roundWinner;
  return g.phase === 'ko' && g.timer > 0 && (w === 0 || w === 1) && g.wins[w] + 1 >= 2 && g.phaseF < 80;
}

let canImgPromise = null;
export function canImage() {
  if (!canImgPromise) canImgPromise = loadImage('assets/can/garra.svg');
  return canImgPromise;
}

// All animations live in one compressed file (tools/optimize/build.mjs): each model's own clips
// as "<model>:<clip>" and the Mixamo ones as "mixamo:<clip>". Every fighter uses the Mixamo
// skeleton, so a clip made on one plays on the others. Its bare node tree is Hotmonster's
// skeleton, the reference rig the clips were made for.
export const ANIMS_URL = 'assets/models/anims.glb';
const ORDER = ['hotmonster', 'flash', 'anderon', 'hgl', 'davidson', 'trump', 'mixamo']; // first one wins for shared clips
let sharedPromise = null;
export function sharedClips() {
  if (!sharedPromise) sharedPromise = loadShared();
  return sharedPromise;
}
async function loadShared() {
  const gltf = await loadGLTF(ANIMS_URL);
  setReferenceRig(gltf.scene);
  const own = {}, shared = new Map();
  const named = (clip, name) => { const c = clip.clone(); c.name = name; return c; };
  const byPrefix = (pre) => gltf.animations.filter((a) => a.name.startsWith(pre + ':'));
  for (const pre of ORDER) {
    own[pre] = [];
    for (const a of byPrefix(pre)) {
      const name = a.name.slice(pre.length + 1);
      own[pre].push(named(a, name));
      if (!shared.has(name)) shared.set(name, named(a, name));
    }
  }
  return { own, shared: [...shared.values()] };
}

// The clips a fighter plays: its own model's first, then the shared ones.
export async function fighterClips(char) {
  const { own, shared } = await sharedClips();
  const mine = own[char] || [];
  const names = new Set(mine.map((a) => a.name));
  return [...mine, ...shared.filter((a) => !names.has(a.name))];
}

// The props the fighters hold (modelled in Blender: tools/blender/props.py). Optional: without
// the file the game draws simple shapes instead.
export const PROPS_URL = 'assets/models/props.glb';
let propsPromise = null;
export function propModels() {
  if (!propsPromise) propsPromise = loadGLTF(PROPS_URL).then((g) => g.scene).catch(() => null);
  return propsPromise;
}

// Jorge's electric guitar (made in Meshy: tools/optimize/guitar.mjs), only loaded when he plays.
export const GUITAR_URL = 'assets/models/guitar.glb';
let guitarPromise = null;
function guitarModel() {
  if (!guitarPromise) guitarPromise = loadGLTF(GUITAR_URL).then((g) => g.scene).catch(() => null);
  return guitarPromise;
}

// Files a match needs (for the loading bar).
export function matchFiles(chars, skins = []) {
  return [ANIMS_URL, PROPS_URL, ...(chars.includes('jorge') ? [GUITAR_URL] : []), ...new Set(chars.map((c, i) => lookOf(c, skins[i]).model))];
}

export class GameView {
  static async create(chars, stage = 'feira', skins = []) {
    const [canImg, props, guitar] = await Promise.all([canImage(), propModels(), chars.includes('jorge') ? guitarModel() : null]);
    const looks = chars.map((c, i) => lookOf(c, skins[i]));
    const [g0, g1] = await Promise.all(looks.map((l) => loadGLTF(l.model)));
    const fighters = [];
    for (let i = 0; i < 2; i++) {
      // Mirror match with the same look: tint P2.
      const tint = i === 1 && chars[0] === chars[1] && looks[0].skin === looks[1].skin ? 0x9fc6ff : null;
      const id = chars[i];
      fighters.push(new Character(i ? g1 : g0, { id, tint, extraClips: await fighterClips(id), size: looks[i].size, mixamo: looks[i].mixamo }));
    }
    fighters.forEach(c => { c.cartoon = prepareCartoon(c); });
    return new GameView(fighters, canImg, stage, props, guitar);
  }

  constructor(fighters, canImg, stage, props = null, guitar = null) {
    this.arena = new Arena(canImg, stage);
    this.scene = this.arena.scene;
    this.chars = fighters;
    this.fx = new Effects(this.scene, canImg, props, guitar);
    const shadowTex = shadowTexture();
    this.shadows = fighters.map((c) => {
      this.scene.add(c.root);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
      s.rotation.x = -Math.PI / 2;
      s.renderOrder = 1;
      this.scene.add(s);
      return s;
    });
    this.auras = fighters.map(() => new Aura(this.scene, this.fx.glowGreen));
    this.trails = fighters.map(() => new Trail(this.scene, 0xffffff));
    this.flash = [0, 0];
    this.T = 0;
    this.prev = null;           // fighter/projectile positions one sim frame ago
    this.yaw = [null, null];    // displayed facing angle (turns smoothly)
  }

  // Called right before each sim step, so render() can draw between two frames.
  snapshot(g) {
    this.prev = {
      f: g.f.map((f) => [f.x, f.y]),
      p: new Map(g.proj.map((p) => [p.id, [p.x, p.y]])),
      frame: g.frame,
    };
  }

  handleEvents(events) {
    this.push ||= [null, null];
    for (const ev of events) {
      // Every strong punch thrown picks the next of its looks (straight, hook, other hook).
      if (ev.t === 'move' && (ev.mv === 'hp' || ev.mv === 'nhp')) (this.hpCount ||= [0, 0])[ev.f]++;
      if (ev.t === 'hit') {
        (this.contacts ||= []).push(ev); // drawn once this frame's poses are in place (see render)
        this.flash[ev.f] = ev.big ? 0.2 : ev.heavy ? 0.14 : 0.08;
        this.push[ev.f] = null;
        if (ev.feel && !ev.ko) {
          const a = ev.feel.ang * Math.PI / 180, x = Math.cos(a) * ev.dir, y = Math.sin(a);
          this.arena.kick(x * ev.feel.kick / 1000, y * ev.feel.kick / 1000);
          this.push[ev.f] = { x, y, k: 0.02 + ev.feel.kick / 4000, t: 0 };
        } else this.arena.shake = Math.max(this.arena.shake, ev.ko ? 0.35 : ev.big ? 0.26 : ev.heavy ? 0.14 : 0.05);
        this.arena.cheer(ev.ko ? 1.5 : ev.big ? 1 : ev.heavy ? 0.5 : 0.15);
      } else if (ev.t === 'block') (this.contacts ||= []).push(ev);
      else if (ev.t === 'splash' && ev.kind === 'racao') this.fx.splash(ev.x, ev.air ? 1200 : 0);
      else if (ev.t === 'splash' && ev.kind === 'chocolate') { this.fx.splash(ev.x, ev.air ? 1300 : 0); this.fx.sparks(ev.x, ev.air ? 1400 : 100); }
      else if (ev.t === 'splash' && ev.kind === 'bola') { this.fx.sparks(ev.x, ev.air ? 1300 : 600); this.fx.dust?.(ev.x); }
      else if (ev.t === 'splash' && (ev.kind === 'screwdriver' || ev.kind === 'chave' || ev.kind === 'martelo' || ev.kind === 'algema' || ev.kind === 'pneu' || ev.kind === 'golfe' || ev.kind === 'goma' || ev.kind === 'popup')) this.fx.sparks(ev.x, ev.air ? 1300 : 100);
      else if (ev.t === 'splash' && ev.kind === 'muro') { this.fx.rubble(ev.x); this.arena.shake = Math.max(this.arena.shake, 0.6); }
      else if (ev.t === 'smoke') this.fx.smoke(ev.x);
      else if (ev.t === 'shout') { this.fx.shout(ev.x, ev.dir); this.arena.shake = Math.max(this.arena.shake, 0.08); }
      else if (ev.t === 'cuff') this.fx.cuff(ev.x);
      else if (ev.t === 'thud') { this.fx.dust(ev.x); this.arena.shake = Math.max(this.arena.shake, 0.1); }
      else if (ev.t === 'bounce') { this.fx.dust(ev.x); this.fx.dust(ev.x); this.arena.shake = Math.max(this.arena.shake, 0.22); }
      else if (ev.t === 'shot') {
        // Muzzle flash at the gun (in front of the shooter's hands).
        const c = this.chars[ev.f];
        const pos = c.b.RightHand.getWorldPosition(new THREE.Vector3());
        pos.add(new THREE.Vector3(0, 0, 0.3).applyQuaternion(c.model.getWorldQuaternion(new THREE.Quaternion())));
        this.fx.muzzle(pos);
        this.arena.shake = Math.max(this.arena.shake, 0.05);
      } else if (ev.t === 'land') this.fx.dust(this.lastState?.f[ev.f].x ?? 0);
      else if (ev.t === 'wave') { this.fx.wave(ev.x, ev.big); this.arena.shake = Math.max(this.arena.shake, ev.big ? 0.6 : 0.3); }
      else if (ev.t === 'riff') { this.fx.riff(ev.x, ev.dir, ev.big); this.arena.shake = Math.max(this.arena.shake, ev.big ? 0.3 : 0.06); }
      else if (ev.t === 'amp') this.fx.amp(ev.x, ev.dir);
      else if (ev.t === 'smash') { this.fx.smash(ev.x); this.arena.shake = Math.max(this.arena.shake, 0.25); }
      else if (ev.t === 'glitch') { this.fx.glitch(ev.x, ev.dir); this.arena.shake = Math.max(this.arena.shake, 0.12); }
      else if (ev.t === 'heal') {
        const c = this.chars[ev.f];
        if (ev.drain != null) this.fx.drain(this.chars[ev.drain].b.Spine2?.getWorldPosition(new THREE.Vector3()) ?? this.chars[ev.drain].b.Head.getWorldPosition(new THREE.Vector3()), c.b.Spine2?.getWorldPosition(new THREE.Vector3()) ?? c.b.Head.getWorldPosition(new THREE.Vector3()));
        this.fx.heal(c.b.Head.getWorldPosition(new THREE.Vector3()), ev.amount);
        this.flash[ev.f] = 0;
      }
    }
  }

  // Flash and sparks of this frame's blows, at the spot where the fist or foot touches (the middle of the hit box when the
  // blow isn't the body's: shots, waves, weapons).
  showContacts(g) {
    for (const ev of this.contacts || []) {
      const by = 1 - ev.f, m = g.f[by].st === 'attack' && CHARACTERS[g.f[by].char].moves[g.f[by].mv];
      const melee = m && m.box && !m.projectile && !m.rain && !ev.slam;
      const spot = melee && contactPoint(this.chars[by], this.chars[ev.f], g.f[by].facing, ev.t === 'block', ev.y / 1000);
      // In front of the fighters, on the line from the camera to the contact, so it shows right on it.
      if (spot) spot.lerp(this.arena.camera.position, 0.07);
      if (ev.t === 'block') this.fx.block(ev, spot); else this.fx.hit(ev, spot);
    }
    this.contacts = null;
  }

  // Training: the sim's collision boxes drawn over the fighters (cyan = can be hit, red = an
  // active attack, yellow = projectiles). Boxes are in sim units (1/1000 of a world unit).
  setBoxes(on) {
    this.boxesOn = on;
    if (on && !this.boxes) {
      const make = (color) => {
        const o = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
          [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => new THREE.Vector3(x, y, 0))),
          new THREE.LineBasicMaterial({ color, transparent: true, depthTest: false }));
        o.renderOrder = 20; o.visible = false; o.frustumCulled = false;
        this.scene.add(o);
        return o;
      };
      this.boxes = { hurt: [make(0x64f9ff), make(0x64f9ff)], hit: [make(0xff4060), make(0xff4060)], proj: [0, 1, 2, 3].map(() => make(0xffe14a)) };
    }
    if (this.boxes && !on) for (const o of [...this.boxes.hurt, ...this.boxes.hit, ...this.boxes.proj]) o.visible = false;
  }

  drawBoxes(g) {
    const put = (o, b) => {
      o.visible = !!b;
      if (!b) return;
      o.position.set(b[0] / 1000, b[1] / 1000, 0);
      o.scale.set(Math.max(1, b[2] - b[0]) / 1000, Math.max(1, b[3] - b[1]) / 1000, 1);
    };
    g.f.forEach((f, i) => {
      put(this.boxes.hurt[i], hurtbox(f));
      put(this.boxes.hit[i], f.st === 'attack' && moveActive(f) ? attackBox(f) : null);
    });
    this.boxes.proj.forEach((o, k) => put(o, g.proj[k] ? projectileBox(g.proj[k]) : null));
  }

  render(renderer, g, dt, frac = 1) {
    this.push ||= [null, null];
    this.T += dt;
    this.lastState = g;
    if (this.boxesOn) this.drawBoxes(g);
    // Only interpolate from the frame right before this one (not across round resets).
    const prev = this.prev && this.prev.frame === g.frame - 1 ? this.prev : null;
    const lk = prev ? frac : 1;
    const poses = [];
    const pos = g.f.map((f, i) => {
      const [px, py] = prev ? prev.f[i] : [f.x, f.y];
      return [(px + (f.x - px) * lk) / 1000, (py + (f.y - py) * lk) / 1000];
    });
    this.posX = [pos[0][0], pos[1][0]]; // the camera follows the sim, not the drawn back-off below
    this.back ||= [0, 0]; this.backDir ||= [1, -1];
    g.f.forEach((f, i) => {
      if (f.st === 'attack' || !this.back[i]) this.backDir[i] = f.facing; // turning around on the way back doesn't jump
      if (g.hitstop === 0) this.back[i] = this.noStop ? 0 : backOff(f, g.f[1 - i], this.back[i], dt);
      pos[i][0] -= this.backDir[i] * this.back[i] / 1000;
    });
    for (let i = 0; i < 2; i++) {
      const f = g.f[i];
      const c = this.chars[i];
      // Being thrown: drawn on the thrower's spot (the paired clip places the body).
      const thrown = f.st === 'thrown' && CHARACTERS[g.f[1 - i].char].moves.throw.throw.kind === 'behind';
      const [x, y] = pos[thrown ? 1 - i : i];
      c.root.position.set(x, y, 0);
      // Vanished in the smoke (Davidson's NUVEM DE FUMAÇA): not drawn, no shadow.
      const mv = f.st === 'attack' ? CHARACTERS[f.char].moves[f.mv] : null;
      const gone = !!mv?.vanish && f.sf >= mv.vanish[0] + 4 && f.sf <= mv.vanish[1] + 1;
      c.root.visible = !gone;
      this.shadows[i].visible = !gone;
      // Whoever gets hit shakes in place during the hit-stop.
      if (g.hitstop > 0 && (f.st === 'hit' || f.st === 'block' || f.st === 'fall') && g.phase !== 'intro') {
        const p = f.st !== 'block' && this.push[i];
        if (p) {
          // Blow with its own feel: shoved the way the force goes, trembling less and less.
          p.t += dt;
          const w = p.k * (0.6 + Math.cos(p.t * 95) * Math.exp(-p.t * 7));
          c.root.position.x += p.x * w; c.root.position.y = Math.max(0, c.root.position.y + p.y * w);
        } else c.root.position.x += Math.sin(this.T * 95) * (f.st === 'block' ? 0.015 : 0.035);
      }
      // Turning around goes through facing the camera instead of popping.
      const want = (thrown ? g.f[1 - i].facing : f.facing) * FACE_ANGLE;
      if (this.yaw[i] === null) this.yaw[i] = want;
      if (thrown) this.yaw[i] = this.yaw[1 - i] ?? want;
      else if (gone) this.yaw[i] = want; // comes out of the smoke already turned
      else this.yaw[i] += (want - this.yaw[i]) * (1 - Math.pow(0.0005, dt));
      c.root.rotation.y = this.yaw[i];
      // Animation time runs between sim frames too (except while the hit-stop freezes it).
      const sub = g.hitstop > 0 || !prev ? 0 : frac;
      // Leaving a crouch (render only): play the stand-up for a moment.
      const low = f.st === 'crouch' || (f.st === 'block' && f.guardLow) || (f.st === 'attack' && f.mv[0] === 'c');
      this.standT ||= [null, null]; this.wasLow ||= [false, false];
      if (low) this.standT[i] = null;
      else if (this.wasLow[i] && (f.st === 'idle' || f.st === 'walk')) this.standT[i] = 0;
      else if (this.standT[i] != null) this.standT[i] = f.st === 'idle' || f.st === 'walk' ? this.standT[i] + dt : null;
      this.wasLow[i] = low;
      const view = { ...f, x: x * 1000, sf: noToque(f, f.sf + sub), standT: this.standT[i], flip: this.somersault(i, f, g, dt),
        hpCount: Math.max(0, (this.hpCount?.[i] ?? 1) - 1) };
      // Falling: a new hit or a bounce restarts the fall's count, the body goes on from where it was (see tipped).
      const D = (this.falls ||= [{}, {}])[i];
      if (f.st !== 'fall') { D.from = 0; D.k = 0; } else if (f.sf < D.sf) D.from = Math.max(0, D.k);
      D.sf = f.st === 'fall' ? f.sf : 0;
      if (f.st !== 'down') D.thrown = f.st === 'thrown';
      view.fallFrom = D.from; view.fromThrow = D.thrown;
      const P = poseFor(view, g, this.T + i * 0.37);
      D.k = view.fallK ?? D.k;
      poses.push(P);
      c.root.updateMatrixWorld(true);
      if (thrown) P.hipsOf = this.chars[1 - i].hipsHeight;
      c.applyPose(P, dt);
      if (!thrown) standOnFoot(c, (this.stand ||= [{}, {}])[i], f, dt, g.hitstop > 0);
      c.cartoon?.(this.arena.cartoon);
      const sh = this.shadows[i];
      sh.position.set(x, 0.012, 0);
      const k = Math.max(0.3, 1 - y / 2.5);
      sh.scale.set(k, k, k);
      // Flash's GARRA buff, and Davidson's chill while his super heals him.
      const chill = f.char === 'davidson' && f.st === 'attack' && f.mv === 'super' && f.sf >= 30;
      this.auras[i].update(f.buff > 0 || chill, x, y, this.T, chill ? 0.7 : f.buff < 90 ? (f.buff % 20 < 10 ? 0.4 : 1) : 1);
      this.flash[i] = Math.max(0, this.flash[i] - dt);
      c.setFlash(this.flash[i] > 0 ? 1 : 0);
    }
    this.pulls ||= [{}, {}];
    // Up close the fist or foot stops at the body instead of going through it.
    for (let i = 0; i < 2; i++) if (this.chars[i].root.visible && !this.noStop) stopAtBody(this.chars[i], this.chars[1 - i], g.f[i], g.f[1 - i], g.f[i].sf, this.pulls[i], dt);
    for (let i = 0; i < 2; i++) this.updateTrail(i, g.f[i], this.chars[i]);
    this.showContacts(g);
    this.fx.holdItems(this.chars, poses);
    this.fx.syncProjectiles(g.proj, dt, prev ? prev.p : null, lk);
    this.fx.update(dt);
    this.arena.update(dt, this.T);
    this.arena.updateCamera(this.posX[0], this.posX[1], dt, this.focusFor(g));
    renderer.render(this.scene, this.arena.camera);
  }

  // Forward jumps do a cartoon somersault (render only). Decided at take-off: not when jumping
  // after a launched opponent (f.chase). It turns in FLIP_FRAMES; an air attack thrown halfway
  // speeds it up to finish the turn instead of snapping upright.
  somersault(i, f, g, dt) {
    const S = (this.flips ||= [null, null]);
    const airborne = f.y > 0 && (f.st === 'air' || (f.st === 'attack' && CHARACTERS[f.char].moves[f.mv]?.air));
    if (!airborne) { S[i] = null; return 0; }
    if (!S[i]) S[i] = { on: f.vx !== 0 && Math.sign(f.vx) === f.facing && !f.chase, k: 0 };
    const s = S[i];
    if (!s.on || s.k >= 1) return 0;
    if (g.hitstop === 0) s.k = Math.min(1, s.k + (dt * 60 * (f.st === 'attack' ? 3 : 1)) / FLIP_FRAMES);
    const e = s.k * s.k * (3 - 2 * s.k);
    return e >= 1 ? 0 : e * Math.PI * 2;
  }

  // Strong attacks leave a ribbon behind the limb that is reaching out the most.
  updateTrail(i, f, c) {
    const m = f.st === 'attack' ? CHARACTERS[f.char].moves[f.mv] : null;
    const strong = m && m.rank >= 2 && !m.buff && !m.rain
      && f.sf >= m.startup - 3 && f.sf <= m.startup + Math.max(m.active, 4) + 2;
    // Follow the limb that is moving fastest (the one doing the hitting).
    const now = LIMBS.map((n) => c.b[n].getWorldPosition(new THREE.Vector3()));
    const last = this.limbPrev?.[i];
    let p = null;
    if (strong && last) {
      let best = -1;
      for (let j = 0; j < LIMBS.length; j++) {
        const d = now[j].distanceToSquared(last[j]);
        if (d > best) { best = d; p = now[j]; }
      }
      if (this.trailLimb?.[i] != null && f.sf > m.startup - 3) p = now[this.trailLimb[i]];
      else (this.trailLimb ||= [null, null])[i] = now.indexOf(p);
    } else if (this.trailLimb) this.trailLimb[i] = null;
    (this.limbPrev ||= [null, null])[i] = now;
    this.trails[i].setColor(f.buff > 0 ? 0x7dff1a : TRAIL_COLORS[f.char] || 0xffffff);
    this.trails[i].update(p);
  }

  focusFor(g) {
    if (isFinalKO(g)) {
      const loser = g.f[1 - g.roundWinner];
      return { x: loser.x / 1000, z: 6.2 };
    }
    // Super freeze: zoom on whoever started it.
    if (g.hitstop > 0) {
      const f = g.f.find((x) => x.st === 'attack' && (x.mv === 'super' || x.mv === 'max') && x.sf <= 1);
      if (f) return { x: f.x / 1000, z: 5.6 };
    }
    return null;
  }

  // Every match loads its own fighters and arena, so everything they put on the graphics card is
  // freed here (about 27 MB a match). What is kept for the next match (props, can label) only loses
  // its copy on the card: three.js uploads it again when it is drawn.
  // Materials are left alone on purpose: disposing them would throw away the compiled shaders, and
  // the next match would stutter compiling them again.
  dispose() {
    for (const t of texturesOf([this.scene, ...this.chars, this.fx, this.arena])) t.dispose();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isSkinnedMesh) o.skeleton.dispose();
      if (o.isLight || o.isInstancedMesh) o.dispose(); // shadow map, instance buffers
    });
  }
}

// Every texture reachable from these objects: on meshes in the scene, and the ones the effects and
// fighters keep in their fields for later (hit words, smoke, the look that is not showing).
function texturesOf(roots) {
  const found = new Set(), seen = new Set(), todo = [...roots];
  while (todo.length) {
    const v = todo.pop();
    if (!v || typeof v !== 'object' || seen.has(v) || ArrayBuffer.isView(v)) continue;
    seen.add(v);
    if (v.isTexture) found.add(v);
    else if (v.isObject3D) todo.push(v.material, ...v.children);
    else if (v instanceof Map || v instanceof Set) todo.push(...v.values());
    else if (Array.isArray(v) || v.isMaterial || Object.getPrototypeOf(v) === Object.prototype || roots.includes(v)) todo.push(...Object.values(v));
  }
  return found;
}
