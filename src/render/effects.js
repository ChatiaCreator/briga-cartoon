// Visual effects: impact bursts, dog food bags and kibble, the GARRA can, buff aura, dust.
import * as THREE from 'three';
import { bagTexture, burstTexture, glowTexture, ringTexture } from './textures.js';


// Black outline around a prop, like the fighters' (the back faces pushed out along the normals).
const PROP_OUTLINE = (() => {
  const m = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed += normalize(normal) * 0.0035;');
  };
  return m;
})();

// A modelled prop (assets/models/props.glb, made in Blender by tools/blender/props.py) in the
// game's cartoon look: toon materials with the model's colours and textures, and an outline.
export function toonProp(src) {
  const o = src.clone(true);
  const meshes = [];
  o.traverse((m) => { if (m.isMesh) meshes.push(m); });
  const toon = new Map();
  const conv = (mt) => {
    if (!toon.has(mt)) toon.set(mt, new THREE.MeshToonMaterial({ color: mt.color.clone(), map: mt.map || null }));
    return toon.get(mt);
  };
  for (const m of meshes) {
    m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
    m.castShadow = true;
    m.add(new THREE.Mesh(m.geometry, PROP_OUTLINE));
  }
  return o;
}

export class Effects {
  // props: the scene of assets/models/props.glb, or null (then simple shapes stand in).
  // guitar: the scene of assets/models/guitar.glb (matches with Jorge), or null.
  constructor(scene, canImg, props = null, guitar = null) {
    this.guitarModel = guitar;
    this.scene = scene;
    const model = (name) => { const n = props?.getObjectByName(name); return n ? toonProp(n) : null; };
    this.items = [];
    this.bursts = {
      light: burstTexture('', '#fff59d', '#ff9800'),
    };
    this.glowGreen = glowTexture('rgba(125,255,26,0.9)');
    this.dustTex = glowTexture('rgba(235,220,200,0.8)');

    // Dog food bag (thrown and in hand).
    const bagTex = bagTexture();
    const side = new THREE.MeshToonMaterial({ color: 0xa86c33 });
    const front = new THREE.MeshToonMaterial({ map: bagTex });
    this.bagGeo = new THREE.BoxGeometry(0.34, 0.44, 0.14);
    this.bagMats = [side, side, side, side, front, front];
    this.bagModel = model('Bag');
    this.handBags = [this.makeBag(), this.makeBag()];
    for (const bag of this.handBags) { bag.visible = false; scene.add(bag); }
    this.projMeshes = new Map();
    // Football (Gustavo's BICUDA!): white with black patches.
    const bc = document.createElement('canvas'); bc.width = 256; bc.height = 128;
    const bx = bc.getContext('2d'); bx.fillStyle = '#fafafa'; bx.fillRect(0, 0, 256, 128); bx.fillStyle = '#151515';
    for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
      const x = col * 51.2 + (row % 2) * 25.6 + 12, y = 22 + row * 42; bx.beginPath();
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; bx.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13); }
      bx.fill();
    }
    const ballTex = new THREE.CanvasTexture(bc); ballTex.colorSpace = THREE.SRGBColorSpace;
    this.ballGeo = new THREE.SphereGeometry(0.15, 20, 14);
    this.ballMat = new THREE.MeshToonMaterial({ map: ballTex });
    this.handBall = new THREE.Mesh(this.ballGeo, this.ballMat);
    this.handBall.visible = false;
    scene.add(this.handBall);

    // GARRA can.
    let canTex = null;
    if (canImg) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 256;
      c.getContext('2d').drawImage(canImg, 0, 0, 512, 256);
      canTex = new THREE.CanvasTexture(c);
      canTex.colorSpace = THREE.SRGBColorSpace;
    }
    const top = new THREE.MeshToonMaterial({ color: 0xbbbbbb });
    const body = new THREE.MeshToonMaterial({ map: canTex, color: canTex ? 0xffffff : 0x111111 });
    const can = model('Can') || new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 20), [body, top, top]);
    this.cans = [can, can.clone()];
    const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.16, 0.018),
      new THREE.MeshToonMaterial({ color: 0x233149 }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.13),
      new THREE.MeshBasicMaterial({ color: 0x73c6df }));
    screen.position.z = 0.0095;
    caseMesh.add(screen);
    this.phones = [caseMesh, caseMesh.clone()];
    // Referee's red card (PROVOCAR "CARTÃO VERMELHO"): a little bigger than a real one so it reads.
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.006), new THREE.MeshBasicMaterial({ color: 0xe3121b }));
    const cardEdge = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.004), new THREE.MeshBasicMaterial({ color: 0x1a0a0a }));
    card.add(cardEdge);
    this.cards = [card, card.clone()];
    // Hallsmonster's giant lollipop (PIRULITADA): a white stick along +X from the fist and a swirled
    // candy disc at its end, facing +Z (the camera).
    const swirl = document.createElement('canvas'); swirl.width = swirl.height = 128;
    const sx = swirl.getContext('2d');
    sx.fillStyle = '#fff6fb'; sx.fillRect(0, 0, 128, 128);
    sx.lineWidth = 11; sx.strokeStyle = '#ff2d8a'; sx.beginPath();
    for (let a = 0; a < Math.PI * 9; a += 0.05) { const r = a * 2.1; sx.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
    sx.stroke();
    const candyTex = new THREE.CanvasTexture(swirl); candyTex.colorSpace = THREE.SRGBColorSpace;
    const lolly = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), new THREE.MeshBasicMaterial({ color: 0xf4f1ea }));
    stick.rotation.z = -Math.PI / 2; stick.position.x = 0.17;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.045, 32), [
      new THREE.MeshBasicMaterial({ color: 0xff5aa8 }), new THREE.MeshBasicMaterial({ map: candyTex }), new THREE.MeshBasicMaterial({ map: candyTex })]);
    disc.rotation.x = Math.PI / 2; disc.position.x = 0.5;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.163, 0.163, 0.03, 32), new THREE.MeshBasicMaterial({ color: 0x3a0a1e }));
    rim.rotation.x = Math.PI / 2; rim.position.x = 0.5;
    lolly.add(stick, disc, rim);
    this.lollies = [lolly, lolly.clone()];
    // Hotmonster's dumbbells (victory curls): a handle along X through the fist and a black
    // plate at each end. One per hand, for each fighter.
    const bell = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), new THREE.MeshBasicMaterial({ color: 0x9a9ca3 }));
    handle.rotation.z = Math.PI / 2;
    bell.add(handle);
    for (const x of [-0.11, 0.11]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16), new THREE.MeshBasicMaterial({ color: 0x1c1c20 }));
      plate.rotation.z = Math.PI / 2; plate.position.x = x;
      bell.add(plate);
    }
    this.bells = [bell, bell.clone(), bell.clone(), bell.clone()];
    for (const prop of [...this.cans, ...this.phones, ...this.cards, ...this.lollies, ...this.bells]) { prop.visible = false; scene.add(prop); }

    // Davidson's huge joint (along +Y: filter at 0, lit end at the top), the lighter flame and
    // the glow of the tip while he drags.
    this.joint = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.013, 0.27, 10), new THREE.MeshToonMaterial({ color: 0xf4f0e2 }));
    paper.position.y = 0.135;
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.035, 10), new THREE.MeshToonMaterial({ color: 0xd9b07a }));
    filter.position.y = 0.0175;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a1a }));
    tip.position.y = 0.275; tip.scale.y = 0.5;
    this.joint.add(paper, filter, tip);
    this.joint.userData.tip = tip;
    const jointModel = model('Joint');
    if (jointModel) {
      // The lit end glows (unlit, recoloured during a drag).
      const t = jointModel.getObjectByName('Tip');
      t.material = new THREE.MeshBasicMaterial({ color: 0xff6a1a });
      t.children.forEach((c) => { c.visible = false; });
      jointModel.userData.tip = t;
      this.joint = jointModel;
    }
    this.joint.visible = false;
    scene.add(this.joint);
    this.smokeTex = glowTexture('rgba(225,236,222,0.5)');
    this.emberGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,120,30,0.95)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.emberGlow.visible = false;
    scene.add(this.emberGlow);
    this.lighter = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 92, 2, 32, 80, 40); gr.addColorStop(0, '#fff8c0'); gr.addColorStop(0.35, '#ffb020'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 6); g.quadraticCurveTo(62, 80, 32, 122); g.quadraticCurveTo(2, 80, 32, 6); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true, depthWrite: false }));
    this.lighter.center.set(0.5, 0.05);
    this.lighter.visible = false;
    scene.add(this.lighter);

    // HGL's screwdriver (along +Y: red and yellow handle, steel shaft and tip).
    const screwdriverModel = model('Screwdriver');
    this.makeScrewdriver = () => {
      if (screwdriverModel) return screwdriverModel.clone();
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.13, 10), new THREE.MeshToonMaterial({ color: 0xe8402e }));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 10), new THREE.MeshToonMaterial({ color: 0xffd23f }));
      band.position.y = 0.035;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 8), new THREE.MeshToonMaterial({ color: 0xd9dce6 }));
      shaft.position.y = 0.165;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.006), new THREE.MeshToonMaterial({ color: 0xeef0f6 }));
      tip.position.y = 0.275;
      g.add(handle, band, shaft, tip);
      return g;
    };
    this.screwdriver = this.makeScrewdriver();
    this.screwdriver.visible = false;
    scene.add(this.screwdriver);

    // Genildo's pistol (barrel along +Z) and the bullets with a glowing tracer behind.
    const gunMat = new THREE.MeshToonMaterial({ color: 0x24242c });
    this.gun = new THREE.Group();
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.2), gunMat);
    slide.position.set(0, 0.02, 0.06);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.05), gunMat);
    grip.position.set(0, -0.04, -0.01); grip.rotation.x = -0.25;
    this.gun.add(slide, grip);
    this.gun = model('Pistol') || this.gun;
    // Black on Genildo's black gloves it vanished: bigger, in a lighter gunmetal, so the barrel
    // shows past his hands (the outline still draws it).
    this.gun.scale.setScalar(1.5);
    this.gun.traverse((m) => {
      if (!m.isMesh || !m.material.color) return;
      const c = m.material.color, l = c.getHSL({}).l;
      c.setHex(l > 0.4 ? 0xd6dae2 : l > 0.1 ? 0x6c7382 : 0x474c58);
    });
    // Hallsmonster's wrapped bonbon (held before the throw, then thrown big).
    this.chocModel = model('Chocolate');
    this.handChoc = this.chocModel ? this.chocModel.clone() : new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshToonMaterial({ color: 0x9a1010 }));
    this.handChoc.visible = false;
    scene.add(this.handChoc);
    this.gun.visible = false;
    scene.add(this.gun);
    this.bulletGeo = new THREE.CapsuleGeometry(0.03, 0.1, 3, 8).rotateZ(Math.PI / 2);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
    const tc = document.createElement('canvas'); tc.width = 128; tc.height = 8;
    const tg = tc.getContext('2d'), gr = tg.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, 'rgba(255,200,80,0)'); gr.addColorStop(1, 'rgba(255,240,180,0.9)');
    tg.fillStyle = gr; tg.fillRect(0, 0, 128, 8);
    this.tracerMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.tracerGeo = new THREE.PlaneGeometry(1.0, 0.07);

    // Jorge's electric guitar (body at the origin, neck along +X, strings facing +Z).
    this.guitars = [this.makeGuitar(), this.makeGuitar()];
    for (const gt of this.guitars) { gt.visible = false; scene.add(gt); }

    // Kibble pieces scattered on the ground.
    this.kibbleGeo = new THREE.DodecahedronGeometry(0.05, 0);
    this.kibbleMat = new THREE.MeshToonMaterial({ color: 0x7a4419 });
    this.kibble = [];
  }

  // "FAZ O L!": green and yellow shock-wave rings bursting out of the fighter, one standing up
  // facing the camera and one flat on the floor, with dust.
  // big (FAZ O L GIGANTE): three rings in a row and floor waves that sweep the whole stage.
  wave(x, big = false) {
    if (!this.waveTex) this.waveTex = [ringTexture('rgba(40,220,90,0.95)'), ringTexture('rgba(255,220,40,0.95)')];
    const at = new THREE.Vector3(x / 1000, 1.0, 0.4);
    this.sprite(this.waveTex[0], at, 2.2, 0.55, { grow: 6, additive: true, depthTest: true });
    this.sprite(this.waveTex[1], at.clone(), 1.6, 0.7, { grow: 7.5, additive: true, depthTest: true });
    if (big) {
      for (let i = 1; i <= 3; i++) {
        setTimeout(() => this.floorWave(x, 3.2, 0.9), i * 120);
        this.sprite(this.waveTex[i % 2], at.clone(), 1.2, 0.8 + i * 0.15, { grow: 9 + i * 2, additive: true, depthTest: true });
      }
      for (const dx of [-3, -1.5, 1.5, 3]) this.dust(x + dx * 1000);
    }
    this.floorWave(x);
    this.dust(x);
  }

  floorWave(x, reach = 1, life = 0.7) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.waveTex[1], transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x / 1000, 0.03, 0);
    this.scene.add(floor);
    this.floorWaves = this.floorWaves || [];
    this.floorWaves.push({ obj: floor, age: 0, reach, life });
  }

  // "BUG NO SISTEMA!": a burst of glitch pixels (green, magenta, cyan) shot out of the hands
  // across the stage, and an "ERRO!" sign where it lands.
  glitch(x, dir) {
    if (!this.pixTex) {
      this.pixTex = ['#39ff6a', '#ff2bd6', '#2bf0ff', '#ffffff'].map((col) => {
        const c = document.createElement('canvas'); c.width = c.height = 16;
        const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(1, 1, 14, 14);
        const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t;
      });
      this.errTex = burstTexture('ERRO!', '#39ff6a', '#1b1b1b');
    }
    const from = new THREE.Vector3(x / 1000 + dir * 0.4, 1.3, 0.4);
    for (let i = 0; i < 34; i++) {
      const tex = this.pixTex[i % this.pixTex.length];
      const v = new THREE.Vector3(dir * (3 + Math.random() * 3.5), (Math.random() - 0.5) * 1.6, 0);
      this.sprite(tex, from.clone().add(new THREE.Vector3(0, (Math.random() - 0.5) * 0.5, 0)), 0.14 + Math.random() * 0.2, 0.45 + Math.random() * 0.25,
        { vel: v, grow: 1 });
    }
    this.sprite(this.errTex, new THREE.Vector3(x / 1000 + dir * 1.9, 1.5, 0.6), 1.1, 0.6, { grow: 1.3, rot: (Math.random() - 0.5) * 0.4 });
  }

  // Life stolen (BUG NO SISTEMA!): green pixels flowing from the victim to the thief.
  drain(from, to) {
    if (!this.pixTex) this.glitch(0, 1); // builds the textures (and one harmless burst)
    for (let i = 0; i < 16; i++) {
      const p = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6, 0.3));
      const life = 0.45 + Math.random() * 0.25;
      const v = to.clone().sub(p).divideScalar(life);
      this.sprite(this.pixTex[i % 2 ? 0 : 2], p, 0.1 + Math.random() * 0.1, life, { vel: v, grow: 1 });
    }
  }

  // Phone call heal: a green "+18" rising from the head and sparkles.
  heal(pos, amount) {
    if (!this.healTex) this.healTex = {};
    const key = String(amount);
    if (!this.healTex[key]) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const g = c.getContext('2d');
      g.font = 'bold 84px Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = '#0b3d12'; g.strokeText(`+${amount}`, 128, 66);
      g.fillStyle = '#7dff1a'; g.fillText(`+${amount}`, 128, 66);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      this.healTex[key] = t;
    }
    const p = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.3, 0.3));
    this.sprite(this.healTex[key], p, 0.42, 0.9, { grow: 1.1, vel: new THREE.Vector3(0, 0.7, 0), aspect: 2 });
    for (let i = 0; i < 3; i++) {
      this.sprite(this.glowGreen, pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.3 - Math.random() * 0.6, 0.2)), 0.18, 0.7,
        { grow: 0.6, vel: new THREE.Vector3(0, 0.9 + Math.random() * 0.5, 0) });
    }
  }

  // Metal hitting the floor or a fighter: a quick burst of sparks.
  sparks(x, y) {
    const pos = new THREE.Vector3(x / 1000, y / 1000, 0.4);
    this.flare(pos, 0.75, this.blockFlash ||= glowTexture('rgba(90,170,255,0.95)'));
    for (let i = 0; i < 6; i++) {
      this.sprite(this.glowSpark || (this.glowSpark = glowTexture('rgba(255,230,140,0.95)')), pos.clone(), 0.14, 0.35,
        { vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, 0) });
    }
  }

  makeBag() {
    if (this.bagModel) return this.bagModel.clone();
    const m = new THREE.Mesh(this.bagGeo, this.bagMats);
    m.castShadow = true;
    return m;
  }

  sprite(tex, pos, size, life, opts = {}) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: opts.depthTest ?? false, blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    s.scale.setScalar(size * 0.4);
    s.renderOrder = 10;
    this.scene.add(s);
    this.items.push({ obj: s, life, age: 0, size, grow: opts.grow ?? 1, vel: opts.vel || null, rot: opts.rot || 0, aspect: opts.aspect || 1 });
    return s;
  }

  hit(ev, spot) {
    const pos = spot || new THREE.Vector3(ev.x / 1000, ev.y / 1000, 0.6);
    // No words and no cartoon star over the blow: a short flash at the contact and streaks of light
    // flying the way it goes, so the punch itself is what one sees.
    const size = ev.ko ? 1.5 : ev.feel ? 0.5 + ev.feel.kick / 400 : ev.heavy ? 0.85 : 0.55;
    this.flare(pos, size, this.hitFlash ||= glowTexture('rgba(255,214,110,0.95)'));
    this.streaks(pos, ev.feel || (ev.heavy || ev.ko ? { ang: 5, kick: 130, sparks: 10 } : { ang: 0, kick: 25, sparks: 4 }), ev.dir || 1);
  }

  // A soft coloured glow with a small white core, gone in a few frames.
  flare(pos, size, tex) {
    this.sprite(tex, pos, size, 0.16, { grow: 1.5, additive: true });
    this.sprite(this.whiteCore ||= glowTexture('rgba(255,255,255,1)'), pos, size * 0.5, 0.1, { grow: 1.2, additive: true });
  }

  // Streaks of light flying the way the blow goes (move.feel).
  streaks(pos, feel, dir) {
    const tex = this.glowSpark || (this.glowSpark = glowTexture('rgba(255,230,140,0.95)'));
    const base = feel.ang * Math.PI / 180;
    for (let i = 0; i < feel.sparks; i++) {
      const a = base + (Math.random() - 0.5) * 1.1;
      const x = Math.cos(a) * dir, y = Math.sin(a), v = (3 + Math.random() * 5) * (0.7 + feel.kick / 400);
      this.sprite(tex, pos.clone(), 0.09 + Math.random() * 0.05, 0.22 + Math.random() * 0.16,
        { vel: new THREE.Vector3(x * v, y * v, 0), rot: Math.atan2(y, x), aspect: 7, additive: true });
    }
  }

  block(ev, spot) {
    this.flare(spot || new THREE.Vector3(ev.x / 1000, ev.y / 1000, 0.6), 0.7, this.blockFlash ||= glowTexture('rgba(90,170,255,0.95)'));
  }

  dust(x) {
    for (let i = 0; i < 6; i++) {
      this.sprite(this.dustTex, new THREE.Vector3(x / 1000 + (Math.random() - 0.5) * 0.5, 0.1, 0.3), 0.5, 0.5,
        { grow: 2, depthTest: true, vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.6, 0) });
    }
  }

  // A bag bursts: kibble flies out and stays on the floor for a while.
  splash(x, y) {
    const px = x / 1000, py = Math.max(0.1, (y || 0) / 1000);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(this.kibbleGeo, this.kibbleMat);
      m.position.set(px, py, (Math.random() - 0.3) * 0.8);
      m.castShadow = false;
      this.scene.add(m);
      this.kibble.push({
        obj: m, age: 0, life: 4 + Math.random() * 2,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 2),
      });
    }
    // Spare bags on the floor get removed by syncProjectiles.
  }

  // SUPER MÁXIMO props: HGL's wrench and hammer, Genildo's handcuffs, Trump's wall.
  makeTool(kind) {
    const toon = (c) => new THREE.MeshToonMaterial({ color: c });
    const g = new THREE.Group();
    if (kind === 'chave') {
      const steel = toon(0xb9c0cc);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.025), steel);
      const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 6, 12, Math.PI * 1.4), steel);
      jaw.position.y = 0.24; jaw.rotation.z = -Math.PI * 0.2;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.16, 0.032), toon(0xe8402e));
      grip.position.y = -0.12;
      g.add(bar, jaw, grip);
    } else if (kind === 'martelo') {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.4, 8), toon(0xb07a3a));
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.07), toon(0x4a4e58));
      head.position.y = 0.2;
      g.add(handle, head);
    } else if (kind === 'golfe') {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), toon(0xffffff));
      ball.castShadow = true;
      g.add(ball);
    } else if (kind === 'goma') {
      const candy = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshToonMaterial({ color: 0xff4fa8, emissive: 0x401028 }));
      for (const s of [-1, 1]) {
        const twist = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 8).rotateZ(-s * Math.PI / 2), toon(0xffe0f0));
        twist.position.x = s * 0.15;
        g.add(twist);
      }
      g.add(candy);
    } else if (kind === 'popup') {
      if (!this.popupTex) {
        const c = document.createElement('canvas'); c.width = 256; c.height = 176;
        const x = c.getContext('2d');
        x.fillStyle = '#e8e8ee'; x.fillRect(0, 0, 256, 176);
        x.fillStyle = '#1f5fd6'; x.fillRect(0, 0, 256, 34);
        x.fillStyle = '#fff'; x.font = 'bold 20px Arial'; x.fillText('KaZaA.exe', 10, 24);
        x.fillStyle = '#d33'; x.fillRect(222, 5, 28, 24); x.fillStyle = '#fff'; x.fillText('x', 230, 24);
        x.fillStyle = '#f2b705'; x.beginPath(); x.moveTo(40, 64); x.lineTo(66, 110); x.lineTo(14, 110); x.closePath(); x.fill();
        x.fillStyle = '#000'; x.font = 'bold 34px Arial'; x.fillText('!', 34, 104);
        x.font = 'bold 26px Arial'; x.fillText('ERRO FATAL', 82, 84);
        x.font = '18px Arial'; x.fillText('Você levou um bug.', 82, 112);
        x.fillStyle = '#cfd3dc'; x.fillRect(160, 132, 80, 32); x.strokeStyle = '#555'; x.strokeRect(160, 132, 80, 32);
        x.fillStyle = '#000'; x.font = 'bold 18px Arial'; x.fillText('OK', 186, 154);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        this.popupTex = t;
      }
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.43), new THREE.MeshBasicMaterial({ map: this.popupTex, transparent: true, side: THREE.DoubleSide }));
      g.add(win);
    } else if (kind === 'acorde') {
      if (!this.riffTex) this.riffTex = [ringTexture('rgba(190,80,255,0.95)'), ringTexture('rgba(60,220,255,0.95)')];
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.55 + i * 0.18, 0.9 + i * 0.28),
          new THREE.MeshBasicMaterial({ map: this.riffTex[i % 2], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        ring.position.x = -i * 0.14;
        g.add(ring);
      }
    } else if (kind === 'pneu') {
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.09, 10, 24), toon(0x1d1d22));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 16).rotateX(Math.PI / 2), toon(0xb9c0cc));
      tyre.castShadow = true;
      g.add(tyre, hub);
    } else if (kind === 'algema') {
      const steel = new THREE.MeshToonMaterial({ color: 0xdfe6f0, emissive: 0x334455 });
      for (const s of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 6, 16), steel);
        ring.position.x = s * 0.1;
        g.add(ring);
      }
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.018), steel));
    } else if (kind === 'muro') {
      if (!this.brickMat) {
        const c = document.createElement('canvas'); c.width = 256; c.height = 128;
        const x = c.getContext('2d');
        x.fillStyle = '#d9cbb0'; x.fillRect(0, 0, 256, 128);
        for (let r = 0; r < 8; r++) for (let k = -1; k < 9; k++) {
          x.fillStyle = ['#b5452f', '#a23b28', '#c4553a', '#99412c'][(r * 7 + k * 3) & 3];
          x.fillRect(k * 32 + (r % 2) * 16 + 2, r * 16 + 2, 28, 12);
        }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
        this.brickMat = new THREE.MeshToonMaterial({ map: t });
      }
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.3), this.brickMat);
      wall.castShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.36), new THREE.MeshToonMaterial({ color: 0x8c8c8c }));
      top.position.y = 0.54;
      g.add(wall, top);
    }
    return g;
  }

  makeGuitar() {
    if (this.guitarModel) {
      // The Meshy model stands up (neck along +Y, strings facing +Z, body low): laid along +X
      // with the middle of the body at the origin, like the stand-in below.
      const g = new THREE.Group(), m = toonProp(this.guitarModel);
      m.rotation.z = -Math.PI / 2;
      m.position.x = 0.26;
      g.add(m);
      return g;
    }
    const toon = (c) => new THREE.MeshToonMaterial({ color: c });
    const g = new THREE.Group();
    const red = toon(0xd11a2a), black = toon(0x161616), wood = toon(0x8a5a2b), white = toon(0xf2f2f2), steel = toon(0xcfd4dc);
    // Body: two rounded lobes, a pickguard and two pickups.
    const disc = (r, x, mat, z = 0, t = 0.05) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 20).rotateX(Math.PI / 2), mat); m.position.set(x, 0, z); return m; };
    g.add(disc(0.15, -0.06, red), disc(0.12, 0.08, red));
    g.add(disc(0.07, 0.0, white, 0.027, 0.006));
    for (const x of [-0.05, 0.05]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.012), black); p.position.set(x, 0, 0.03); g.add(p); }
    // Neck, frets and the headstock.
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.025), wood);
    neck.position.set(0.42, 0, 0.012);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.025), black);
    head.position.set(0.71, 0.01, 0.012); head.rotation.z = 0.12;
    g.add(neck, head);
    // Strings from the bridge to the headstock.
    for (const y of [-0.012, 0, 0.012]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.003, 0.003), steel); st.position.set(0.28, y, 0.03); g.add(st); }
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return g;
  }

  // POWER CHORD and SHOW DE ROCK (Jorge): purple and cyan rings of sound out of the guitar.
  riff(x, dir, big = false) {
    if (!this.riffTex) this.riffTex = [ringTexture('rgba(190,80,255,0.95)'), ringTexture('rgba(60,220,255,0.95)')];
    const n = big ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const at = new THREE.Vector3(x / 1000 + dir * (0.5 + i * 0.25), big ? 1.2 : 1.1, 0.5);
      this.sprite(this.riffTex[i % 2], at, (big ? 0.8 : 0.5) + i * 0.12, (big ? 0.5 : 0.35) + i * 0.05,
        { grow: big ? 2.8 : 2.2, additive: true, aspect: 0.6, vel: new THREE.Vector3(dir * (big ? 7 : 3), 0, 0) });
    }
    if (big) for (const dx of [0.8, 2, 3.2]) this.dust(x + dir * dx * 1000);
  }

  // SHOW DE ROCK: a wall of amplifiers rises out of the floor behind him, throbs, and sinks back.
  amp(x, dir) {
    const toon = (c) => new THREE.MeshToonMaterial({ color: c });
    const cab = toon(0x1a1a1e), grill = toon(0x3a3a44), cone = toon(0x101012), logo = toon(0xd11a2a);
    const wall = new THREE.Group();
    for (let col = -1; col <= 1; col++) for (let row = 0; row < 2; row++) {
      const box = new THREE.Group();
      box.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.4), cab));
      const front = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), grill);
      front.position.z = 0.201;
      box.add(front);
      for (const [cx, cy] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) {
        const c = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), cone);
        c.position.set(cx, cy, 0.203);
        box.add(c);
      }
      const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), logo);
      badge.position.set(0, 0.29, 0.204);
      box.add(badge);
      box.position.set(col * 0.64, 0.31 + row * 0.64, 0);
      box.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      wall.add(box);
    }
    wall.position.set(x / 1000 - dir * 1.1, -1.3, -0.8);
    this.scene.add(wall);
    (this.amps ||= []).push({ obj: wall, age: 0 });
    this.dust(x - dir * 1100);
  }

  // The guitar smashed on the floor: splinters, sparks and a big "CRÁS!".
  smash(x) {
    if (!this.smashTex) this.smashTex = burstTexture('CRÁS!', '#ff5252', '#1b1b1b');
    this.sprite(this.smashTex, new THREE.Vector3(x / 1000, 0.9, 0.6), 1.4, 0.6, { grow: 1.3, rot: (Math.random() - 0.5) * 0.4 });
    this.sparks(x, 300);
    const mats = [new THREE.MeshToonMaterial({ color: 0xd11a2a }), new THREE.MeshToonMaterial({ color: 0x8a5a2b }), new THREE.MeshToonMaterial({ color: 0x161616 })];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04 + Math.random() * 0.08, 0.02, 0.03 + Math.random() * 0.05), mats[i % 3]);
      m.position.set(x / 1000, 0.25, (Math.random() - 0.3) * 0.6);
      this.scene.add(m);
      this.kibble.push({ obj: m, age: 0, life: 2.5 + Math.random(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 2) });
    }
  }

  // DISCURSO (Lula): rings of sound out of the mouth, in front of him.
  shout(x, dir) {
    if (!this.waveTex) this.waveTex = [ringTexture('rgba(40,220,90,0.95)'), ringTexture('rgba(255,220,40,0.95)')];
    for (let i = 0; i < 4; i++) {
      const at = new THREE.Vector3(x / 1000 + dir * (0.5 + i * 0.3), 1.55, 0.5);
      this.sprite(this.waveTex[i % 2], at, 0.5 + i * 0.15, 0.35 + i * 0.06, { grow: 2.2, additive: true, aspect: 0.55, vel: new THREE.Vector3(dir * 2.6, 0, 0) });
    }
  }

  // Cloud of smoke (Davidson's NUVEM DE FUMAÇA): he disappears in it and comes out of another.
  smoke(x) {
    if (!this.smokeCloudTex) this.smokeCloudTex = glowTexture('rgba(245,248,240,0.75)');
    for (let i = 0; i < 18; i++) {
      const pos = new THREE.Vector3(x / 1000 + (Math.random() - 0.5) * 0.8, 0.2 + Math.random() * 1.6, 0.5);
      this.sprite(this.smokeCloudTex, pos, 0.35 + Math.random() * 0.25, 0.7 + Math.random() * 0.4,
        { grow: 2.4, vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.4, 0) });
    }
    this.dust(x);
  }

  // Handcuffed (Genildo's OPERAÇÃO POLICIAL): a "PRESO!" sign over the head.
  cuff(x) {
    if (!this.cuffTex) this.cuffTex = burstTexture('PRESO!', '#3da5ff', '#0b1a3a');
    this.sprite(this.cuffTex, new THREE.Vector3(x / 1000, 2.2, 0.6), 1.3, 1.4, { grow: 1.2, rot: (Math.random() - 0.5) * 0.3 });
    this.sparks(x, 1100);
  }

  // The wall hits the floor: rubble and a cloud of dust along it.
  rubble(x) {
    // The wall stays lying there a moment, sinking into the dust.
    const wall = this.makeTool('muro');
    wall.position.set(x / 1000, 0.5, 0);
    this.scene.add(wall);
    (this.fallen ||= []).push({ obj: wall, age: 0 });
    this.splash(x, 200);
    for (const dx of [-700, -250, 250, 700]) this.dust(x + dx);
  }

  makeBullet(dir) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.bulletGeo, this.bulletMat));
    const tr = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    tr.position.x = -0.5 * dir;
    if (dir < 0) tr.rotation.y = Math.PI;
    g.add(tr);
    return g;
  }

  // Muzzle flash where a shot is fired.
  muzzle(pos) {
    this.sprite(this.bursts.light, pos, 0.55, 0.09, { grow: 1.5 });
    this.sprite(this.dustTex, pos, 0.6, 0.4, { grow: 2, vel: new THREE.Vector3(0, 0.4, 0) });
  }

  syncProjectiles(proj, dt, prev = null, k = 1) {
    const seen = new Set();
    for (const p of proj) {
      seen.add(p.id);
      let m = this.projMeshes.get(p.id);
      if (!m) {
        if (p.kind === 'bullet') m = this.makeBullet(Math.sign(p.vx) || 1);
        else if (p.kind === 'chocolate') { m = new THREE.Group(); const c = this.chocModel ? this.chocModel.clone() : this.handChoc.clone(); c.visible = true; c.scale.setScalar(2.6); m.add(c); }
        else if (p.kind === 'bola') { m = new THREE.Mesh(this.ballGeo, this.ballMat); m.castShadow = true; }
        else if (p.kind === 'screwdriver') { m = new THREE.Group(); const s = this.makeScrewdriver(); s.scale.setScalar(2.2); s.position.y = -0.3; m.add(s); }
        else if (p.kind === 'chave' || p.kind === 'martelo') { m = new THREE.Group(); const s = this.makeTool(p.kind); s.scale.setScalar(1.8); s.position.y = -0.1; m.add(s); }
        else if (p.kind === 'pneu' || p.kind === 'golfe' || p.kind === 'goma' || p.kind === 'popup') m = this.makeTool(p.kind);
        else if (p.kind === 'acorde') { m = this.makeTool('acorde'); if (p.vx < 0) m.rotation.y = Math.PI; }
        else if (p.kind === 'algema' || p.kind === 'muro') { m = this.makeTool(p.kind); if (p.kind === 'algema') m.scale.setScalar(1.6); }
        else m = this.makeBag();
        this.scene.add(m);
        this.projMeshes.set(p.id, m);
      }
      const [px, py] = prev?.get(p.id) || [p.x, p.y];
      m.position.set((px + (p.x - px) * k) / 1000, (py + (p.y - py) * k) / 1000, 0);
      if (p.kind === 'chocolate') {
        // Tumbles through the air, glinting.
        m.rotation.z -= dt * 9 * Math.sign(p.vx || 1); m.rotation.y += dt * 4;
        if (Math.random() < 0.3) this.sprite(this.dustTex, m.position.clone(), 0.4, 0.2, { grow: 0.5 });
      } else if (p.kind === 'bola') {
        // Spins fast with a streak of dust behind.
        m.rotation.z -= dt * 26 * Math.sign(p.vx || 1);
        if (Math.random() < 0.6) this.sprite(this.dustTex, m.position.clone(), 0.45, 0.22, { grow: 0.6 });
      } else if (p.kind === 'popup') {
        // Floats along, bobbing and glitching now and then.
        m.position.y += Math.sin(p.age / 6) * 0.04;
        m.rotation.y = Math.sin(p.age / 20) * 0.25;
        if (this.pixTex && Math.random() < 0.15) this.sprite(this.pixTex[Math.floor(Math.random() * 3)], m.position.clone(), 0.12, 0.3, { vel: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), 0) });
      } else if (p.kind === 'acorde') {
        // The rings throb as the wave travels.
        m.children.forEach((r, i) => r.scale.setScalar(1 + 0.12 * Math.sin(p.age / 3 + i * 1.3)));
      } else if (p.kind === 'golfe' || p.kind === 'goma') {
        m.rotation.z -= dt * 18 * Math.sign(p.vx || 1);
      } else if (p.kind === 'pneu') {
        // Rolls along the floor, kicking up dust.
        m.rotation.z -= dt * 12 * Math.sign(p.vx || 1);
        if (Math.random() < 0.5) this.sprite(this.dustTex, new THREE.Vector3(m.position.x, 0.08, 0.3), 0.4, 0.3, { grow: 1.2 });
      } else if (p.kind === 'muro') {
        // Falls flat, wobbling a little.
        m.rotation.z = Math.sin(p.y / 400) * 0.06;
      } else if (p.kind === 'algema') {
        m.rotation.z -= dt * 14 * Math.sign(p.vx || 1); m.rotation.y += dt * 3;
      } else if (p.kind === 'screwdriver' || p.kind === 'chave' || p.kind === 'martelo') {
        // Spins end over end with a white blur behind.
        m.rotation.z -= dt * 22 * Math.sign(p.vx || 1);
        if (Math.random() < 0.5) this.sprite(this.dustTex, m.position.clone(), 0.5, 0.18, { grow: 0.4 });
      } else if (p.kind !== 'bullet') {
        m.rotation.z -= dt * 8 * Math.sign(p.vx || 1);
        m.rotation.y = 0.5;
      }
    }
    for (const [id, m] of this.projMeshes) {
      if (!seen.has(id)) { this.scene.remove(m); this.projMeshes.delete(id); }
    }
  }

  // Match props follow the animated hand, independently for each fighter in a mirror match.
  holdItems(chars, poses) {
    for (const prop of [...this.handBags, ...this.cans, ...this.phones, ...this.cards, ...this.lollies, ...this.bells]) prop.visible = false;
    this.gun.visible = false;
    this.screwdriver.visible = false;
    this.handChoc.visible = false;
    this.handBall.visible = false;
    this.joint.visible = false;
    for (const gt of this.guitars) gt.visible = false;
    this.emberGlow.visible = false;
    this.lighter.visible = false;
    for (let i = 0; i < chars.length; i++) {
      const what = poses[i]?.hand;
      if (!what) continue;
      const c = chars[i];
      if (what === 'gun') {
        // Grip in the right palm, barrel along the aim.
        this.gun.visible = c.pistolTransform(this.gun.position, this.gun.quaternion);
        continue;
      }
      const hand = c.b.RightHand;
      const pos = hand.getWorldPosition(new THREE.Vector3());
      const q = hand.getWorldQuaternion(new THREE.Quaternion());
      if (what === 'phone') {
        this.phones[i].visible = c.phoneTransform(this.phones[i].position, this.phones[i].quaternion);
        continue;
      }
      if (what === 'joint') {
        const pinch = new THREE.Vector3(), dir = new THREE.Vector3();
        if (!c.jointTransform(pinch, dir)) continue;
        // Filter between the fingertips, lit end out of the back of the hand.
        this.joint.visible = true;
        this.joint.position.copy(pinch).addScaledVector(dir, -0.03);
        this.joint.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const tp = this.joint.userData.tip.getWorldPosition(new THREE.Vector3());
        const mode = poses[i].smoke || 'hold';
        const T = performance.now() / 1000;
        // Ember: small while held, big and bright during a drag.
        const drag = mode === 'drag';
        this.emberGlow.visible = mode !== 'light' || T % 0.2 < 0.1;
        this.emberGlow.position.copy(tp);
        this.emberGlow.scale.setScalar(drag ? 0.22 + Math.sin(T * 18) * 0.03 : 0.1);
        this.joint.userData.tip.material.color.setHex(drag ? 0xffd040 : 0xff6a1a);
        if (mode === 'light') {
          // The lighter's flame licking the tip.
          this.lighter.visible = true;
          this.lighter.position.copy(tp).add(new THREE.Vector3(0, -0.07, 0.02));
          this.lighter.scale.set(0.07, 0.14 * (0.85 + Math.sin(T * 30) * 0.15), 1);
        }
        // A thin trail from the tip; a big cloud out of the mouth when he blows.
        if (Math.random() < (drag ? 0.5 : 0.25)) {
          this.sprite(this.smokeTex, tp, 0.1, 1.4, { grow: 2.4, vel: new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.42, 0) });
        }
        if (mode === 'blow' && Math.random() < 0.55) {
          const mouth = c.b.Head.getWorldPosition(new THREE.Vector3());
          const fwd = c.mdir(0, 0, 1);
          mouth.addScaledVector(fwd, 0.14).y -= 0.05;
          this.sprite(this.smokeTex, mouth, 0.16, 2.0, { grow: 4.5, vel: fwd.multiplyScalar(0.55).add(new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.22, 0)) });
        }
        continue;
      }
      if (what === 'guitarra') {
        // Body under the strumming (right) hand, neck running to the fretting (left) hand. The
        // strings face the camera, turned a little towards the opponent so the body's depth
        // shows (side-on, a guitar would be a thin line).
        const gt = this.guitars[i];
        const fwd = c.mdir(0, 0, 1), dir = Math.sign(fwd.x) || 1;
        const along = c.b.LeftHand.getWorldPosition(new THREE.Vector3()).sub(pos);
        if (along.length() < 0.2 || along.x * dir < 0.05) along.set(0.88 * dir, 0.47, 0);
        along.normalize();
        const front = new THREE.Vector3(0, 0, 1).lerp(fwd, 0.3);
        front.addScaledVector(along, -front.dot(along)).normalize();
        const up = new THREE.Vector3().crossVectors(front, along);
        gt.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, front));
        gt.position.copy(pos).addScaledVector(along, -0.04).addScaledVector(front, 0.08);
        gt.visible = true;
        continue;
      }
      if (what === 'halteres') {
        // One in each fist, the handle across the palm.
        [c.b.LeftHand, c.b.RightHand].forEach((h, k) => {
          const db = this.bells[i * 2 + k];
          db.visible = true;
          db.position.copy(h.getWorldPosition(new THREE.Vector3()));
          db.quaternion.copy(h.getWorldQuaternion(new THREE.Quaternion()));
          db.translateY(0.07);
          db.translateZ(0.02);
        });
        continue;
      }
      if (what === 'cartao') {
        // Held up in the left hand, pinched at its lower end, facing the opponent and the camera.
        const lh = c.b.LeftHand, card = this.cards[i];
        card.visible = true;
        card.position.copy(lh.getWorldPosition(new THREE.Vector3()));
        card.quaternion.copy(lh.getWorldQuaternion(new THREE.Quaternion()));
        card.translateY(0.14);
        card.translateZ(0.02);
        continue;
      }
      if (what === 'guitarra_bat') {
        // Swung like an axe: the neck in the right fist, the body out past the thumb (where a
        // sword's blade would be).
        const gt = this.guitars[i];
        const [ki, kp] = c.knuckles;
        if (!ki || !kp) continue;
        const blade = ki.getWorldPosition(new THREE.Vector3()).sub(kp.getWorldPosition(new THREE.Vector3())).normalize();
        const along = blade.clone().negate();
        const front = new THREE.Vector3(0, 0, 1);
        front.addScaledVector(along, -front.dot(along));
        if (front.lengthSq() < 1e-4) front.set(1, 0, 0);
        front.normalize();
        const up = new THREE.Vector3().crossVectors(front, along);
        gt.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, front));
        gt.position.copy(pos).addScaledVector(blade, 0.62);
        gt.visible = true;
        continue;
      }
      if (what === 'pirulito') {
        // Swung like a club: the stick out of the thumb side of the right fist (like the guitar's
        // neck in GUITARRADA), the candy facing the camera.
        const lo = this.lollies[i];
        const [ki, kp] = c.knuckles;
        const blade = ki && kp ? ki.getWorldPosition(new THREE.Vector3()).sub(kp.getWorldPosition(new THREE.Vector3())).normalize()
          : new THREE.Vector3(0, 1, 0).applyQuaternion(q);
        const front = new THREE.Vector3(0, 0, 1);
        front.addScaledVector(blade, -front.dot(blade));
        if (front.lengthSq() < 1e-4) front.set(1, 0, 0);
        front.normalize();
        const up = new THREE.Vector3().crossVectors(front, blade);
        lo.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(blade, up, front));
        lo.position.copy(pos).addScaledVector(blade, -0.04);
        lo.visible = true;
        continue;
      }
      if (what === 'bola') {
        // Held in both hands, in front of the chest.
        const l = c.b.LeftHand.getWorldPosition(new THREE.Vector3()), r = c.b.RightHand.getWorldPosition(new THREE.Vector3());
        this.handBall.visible = true;
        this.handBall.position.copy(l).add(r).multiplyScalar(0.5).addScaledVector(c.mdir(0, 0, 1), 0.06);
        continue;
      }
      if (what === 'chocolate') {
        this.handChoc.visible = true;
        this.handChoc.position.copy(pos);
        this.handChoc.quaternion.copy(q);
        this.handChoc.translateY(0.1);
        this.handChoc.translateZ(0.03);
        continue;
      }
      if (what === 'screwdriver') {
        // Held by the handle, along the fingers.
        this.screwdriver.visible = true;
        this.screwdriver.position.copy(pos);
        this.screwdriver.quaternion.copy(q);
        this.screwdriver.translateY(0.06);
        this.screwdriver.translateZ(0.025);
        continue;
      }
      const obj = what === 'can' ? this.cans[i] : this.handBags[i];
      obj.visible = true;
      obj.position.copy(pos);
      obj.quaternion.copy(q);
      // Offset into the palm.
      obj.translateY(what === 'can' ? 0.12 : 0.18);
      obj.translateZ(what === 'can' ? 0.03 : 0);
      const sip = poses[i].sip;
      if (what === 'can' && sip > 0) {
        obj.position.lerp(pos, sip);
        obj.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0), c.mdir(0, 0.4, -1)), sip);
      }
    }
  }

  update(dt) {
    if (this.amps?.length) {
      this.amps = this.amps.filter((a) => {
        a.age += dt;
        if (a.age >= 2.4) { this.scene.remove(a.obj); return false; }
        const up = Math.min(1, a.age / 0.35), down = Math.max(0, (a.age - 2.0) / 0.4);
        a.obj.position.y = -1.3 + 1.3 * up - 1.3 * down;
        const beat = a.age > 0.55 && a.age < 1.9 ? 1 + 0.035 * Math.abs(Math.sin(a.age * 9)) : 1;
        a.obj.scale.set(beat, beat, 1);
        return true;
      });
    }
    if (this.fallen?.length) {
      this.fallen = this.fallen.filter((w) => {
        w.age += dt;
        if (w.age >= 1.2) { this.scene.remove(w.obj); return false; }
        w.obj.position.y = 0.5 - Math.max(0, w.age - 0.6) * 1.8;
        return true;
      });
    }
    // Floor rings of the "FAZ O L!" wave: spread out and fade.
    if (this.floorWaves?.length) {
      this.floorWaves = this.floorWaves.filter((w) => {
        w.age += dt;
        const k = w.age / (w.life || 0.7);
        if (k >= 1) { this.scene.remove(w.obj); w.obj.material.dispose(); w.obj.geometry.dispose(); return false; }
        w.obj.scale.setScalar(0.6 + 7 * (w.reach || 1) * k);
        w.obj.material.opacity = 1 - k;
        return true;
      });
    }
    const keep = [];
    for (const it of this.items) {
      it.age += dt;
      const k = it.age / it.life;
      if (k >= 1) { this.scene.remove(it.obj); it.obj.material.dispose(); continue; }
      const s = it.size * (0.4 + (it.grow - 0.4) * Math.min(1, k * 3));
      it.obj.scale.set(s * it.aspect, s, 1);
      it.obj.material.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      it.obj.material.rotation = it.rot;
      if (it.vel) it.obj.position.addScaledVector(it.vel, dt);
      keep.push(it);
    }
    this.items = keep;
    const kk = [];
    for (const p of this.kibble) {
      p.age += dt;
      if (p.age > p.life) { this.scene.remove(p.obj); if (p.obj.geometry !== this.kibbleGeo) p.obj.geometry.dispose(); continue; }
      if (p.obj.position.y > 0.05 || p.vel.y > 0) {
        p.vel.y -= 12 * dt;
        p.obj.position.addScaledVector(p.vel, dt);
        p.obj.rotation.x += dt * 10;
        if (p.obj.position.y <= 0.05) {
          p.obj.position.y = 0.05;
          p.vel.y = Math.abs(p.vel.y) > 1.5 ? -p.vel.y * 0.35 : 0;
          p.vel.x *= 0.5; p.vel.z *= 0.5;
        }
      }
      if (p.life - p.age < 0.6) p.obj.scale.setScalar(Math.max(0.01, (p.life - p.age) / 0.6));
      kk.push(p);
    }
    this.kibble = kk;
  }
}

// Green glow around a fighter under the GARRA buff.
export class Aura {
  constructor(scene, tex) {
    this.group = new THREE.Group();
    this.sprites = [];
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.sprites.push(s);
      this.group.add(s);
    }
    this.light = new THREE.PointLight(0x7dff1a, 0, 4);
    this.light.position.y = 1;
    this.group.add(this.light);
    this.group.visible = false;
    scene.add(this.group);
  }

  update(on, x, y, T, strength = 1) {
    this.group.visible = on;
    if (!on) return;
    this.group.position.set(x, y, 0);
    this.light.intensity = 3 * strength;
    this.sprites.forEach((s, i) => {
      const a = T * 2 + i * 0.63;
      const h = ((T * 0.8 + i * 0.37) % 1);
      s.position.set(Math.cos(a) * 0.45, 0.2 + h * 1.8, Math.sin(a) * 0.3);
      s.scale.setScalar(0.5 + 0.3 * Math.sin(T * 6 + i));
      s.material.opacity = (1 - h) * 0.9 * strength;
    });
  }
}

// Fading ribbon that follows a fist or foot during strong attacks.
export class Trail {
  constructor(scene, color) {
    this.n = 14;
    this.points = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.n * 2 * 3);
    this.col = new Float32Array(this.n * 2 * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    const idx = [];
    for (let i = 0; i < this.n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.color = new THREE.Color(color);
    scene.add(this.mesh);
  }

  setColor(c) { this.color.set(c); }

  // p: world position of the limb, or null when no strong attack is active.
  update(p, width = 0.13) {
    if (p) this.points.unshift(p.clone());
    else if (this.points.length) this.points.pop();
    if (this.points.length > this.n) this.points.length = this.n;
    const pts = this.points;
    for (let i = 0; i < this.n; i++) {
      const q = pts[Math.min(i, pts.length - 1)];
      const o = i * 6, c = i * 8;
      if (!q || pts.length < 2) {
        this.col.fill(0, c, c + 8);
        continue;
      }
      const last = pts.length - 1;
      const prev = pts[Math.min(last, Math.max(0, i - 1))], next = pts[Math.min(last, i + 1)];
      // Ribbon width goes across the direction of motion, in the screen plane.
      let dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const k = 1 - i / this.n;
      const w = width * k;
      const nx = (-dy / len) * w, ny = (dx / len) * w;
      this.pos[o] = q.x + nx; this.pos[o + 1] = q.y + ny; this.pos[o + 2] = q.z + 0.05;
      this.pos[o + 3] = q.x - nx; this.pos[o + 4] = q.y - ny; this.pos[o + 5] = q.z + 0.05;
      const a = i < pts.length ? k * 0.9 : 0;
      for (const off of [0, 4]) {
        this.col[c + off] = this.color.r; this.col[c + off + 1] = this.color.g; this.col[c + off + 2] = this.color.b; this.col[c + off + 3] = a;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
