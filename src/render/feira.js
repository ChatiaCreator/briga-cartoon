// The Feira stage: a street market in a small town of the Northeast at sunset (the player's
// painting). The houses, stalls and church are a backdrop plane; the cobbled square is a tile
// unprojected from the painting (tools/optimize/stage_feira.mjs), repeated mirrored over the
// floor so the fighters stand on it in 3D. Pink bougainvillea petals drift down and the street
// lamps glow. Metres; the fight line at z = 0.
import * as THREE from 'three';
import { glowTexture } from './textures.js';

// Drawn further back and a little bigger than the painting's own scale (135 px/m at z -2.4) so
// the whole market fits the camera; the sides are mirrored copies of the painting's edges.
const BACK = { z: -5.2, pxPerM: 112 };
BACK.h = 552 / BACK.pxPerM;
BACK.w = 3012 / BACK.pxPerM;
const BACK_SIDE = 420; // px mirrored onto each side (stage_feira.mjs)
// Floor plane and the size of one tile copy (keep TILE in step with stage_feira.mjs).
const FLOOR = { w: 30, d: 16, z: -5.4 + 8 };
const TILE = [2.8, 3.0];
const SKY = 0xca6ca5; // the painting's top edge
// Street lamps of the painting (px), for their glow.
const LAMPS = [[762, 44, 1.2], [862, 212, 0.7], [1506, 122, 0.9]];

function loadTex(url) {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.stageSurface = /_(floor|road)\./.test(url) ? 'floor' : 'back';
  return t;
}

function petalTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  g.fillStyle = '#e83d9c';
  g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(22, -6, 0, 24); g.quadraticCurveTo(-22, -6, 0, -24); g.fill();
  g.strokeStyle = '#a81f6c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 18); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildFeira(arena) {
  const s = arena.scene;
  s.background = new THREE.Color(SKY);
  s.fog = null;
  s.add(new THREE.HemisphereLight(0xffd6c0, 0x8a4a3a, 1.5));
  arena.sun.color.set(0xffb27a); // low sunset sun
  arena.sun.intensity = 2.6;

  // Sky above the painting, for tall screens.
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(BACK.w * 1.6, 30), new THREE.MeshBasicMaterial({ color: SKY }));
  sky.position.set(0, BACK.h + 14.95, BACK.z - 0.1);
  s.add(sky);

  // Houses, stalls, church: unlit, so the painting keeps its own light.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(BACK.w, BACK.h),
    new THREE.MeshBasicMaterial({ map: loadTex('assets/stages/feira_back.webp') }));
  back.position.set(0, BACK.h / 2, BACK.z);
  s.add(back);

  // The cobbled square: the tile repeated, mirrored so the copies meet without seams.
  const tex = loadTex('assets/stages/feira_floor.webp');
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.repeat.set(FLOOR.w / TILE[0], FLOOR.d / TILE[1]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR.w, FLOOR.d), new THREE.MeshBasicMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, FLOOR.z);
  s.add(floor);
  // Unlit like the painting; the fighters' shadows fall on a catcher just above it.
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR.w, FLOOR.d), new THREE.ShadowMaterial({ opacity: 0.3 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, 0.004, FLOOR.z);
  shade.receiveShadow = true;
  s.add(shade);

  // The street lamps glow (a soft halo over the painted lamp heads).
  const glow = glowTexture('rgba(255,214,140,0.85)');
  arena.feira = { lamps: [], petals: [] };
  for (const [px, py, size] of LAMPS) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set((px + BACK_SIDE) / BACK.pxPerM - BACK.w / 2, BACK.h - py / BACK.pxPerM, BACK.z + 0.05);
    halo.scale.setScalar(size);
    s.add(halo);
    arena.feira.lamps.push({ halo, size });
  }

  // Bougainvillea petals drifting across the square.
  const ptex = petalTexture();
  for (let i = 0; i < 16; i++) {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: ptex, transparent: true, depthWrite: false }));
    p.scale.setScalar(0.15);
    p.userData = { x: -10 + Math.random() * 20, y: Math.random() * 6, z: -3 + Math.random() * 4.5, sp: 0.3 + Math.random() * 0.5, ph: Math.random() * 6 };
    s.add(p);
    arena.feira.petals.push(p);
  }
}

export function updateFeira(a, dt, T) {
  const f = a.feira;
  for (const p of f.petals) {
    const u = p.userData;
    u.y -= u.sp * dt * 0.6; u.x += (0.25 + Math.sin(T * 0.8 + u.ph) * 0.4) * dt; // a light breeze
    if (u.y < 0.02 || u.x > 11) { u.y = 5 + Math.random() * 2; u.x = -11 + Math.random() * 18; }
    p.position.set(u.x, u.y, u.z);
    p.material.rotation = T * 1.5 + u.ph;
  }
  for (const [i, l] of f.lamps.entries()) l.halo.scale.setScalar(l.size * (1 + Math.sin(T * 3 + i * 2) * 0.04));
}
