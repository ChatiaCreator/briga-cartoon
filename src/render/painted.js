// "Painted" stages: one of the player's paintings split in two by tools/optimize/stage_paint.mjs.
// Everything behind the floor is a backdrop plane; the floor was unprojected from the painting
// into a top-down texture, so the fighters stand on it in 3D and it keeps its perspective as the
// camera moves. Metres; the fight line at z = 0.
import * as THREE from 'three';
import { glowTexture } from './textures.js';

// Numbers printed by stage_paint.mjs (back: where the painting's own camera puts it; x: shift that
// centres the painting's vanishing point). Extras: light (hemisphere sky/ground colours and the
// sun's colour), glows (lamps of the painting: [x px, y px, size m]).
export const PAINTED = {
  garagem: { back: { w: 19.53, h: 3.06, z: -2.68, x: 0 }, floor: { w: 36, d: 17, z: 2.5 }, sky: 0x383752,
    light: [0xfff0d8, 0x5a5a7a, 0xfff2dc], glows: [[275, 70, 1.3], [778, 60, 1.3], [1405, 60, 1.3], [1875, 70, 1.3], [1182, 182, 0.9]] },
  laje: { back: { w: 30.29, h: 4.53, z: -4.41, x: 0 }, floor: { w: 36, d: 17, z: 2.5 }, sky: 0x5663ca,
    light: [0xffd0c0, 0x7a4a5a, 0xffa86a], glows: [[255, 190, 0.6], [1113, 228, 2.2]] },
  boaviagem: { back: { w: 29.81, h: 4.88, z: -3.79, x: 0 }, floor: { w: 36, d: 17, z: 2.5 }, sky: 0x0072fd,
    light: [0xffffff, 0xd8c8a0, 0xfff4e0], glows: [] },
  freicaneca: { back: { w: 29.67, h: 5.69, z: -2.31, x: 0 }, floor: { w: 36, d: 17, z: 2.5 }, sky: 0x2874b8,
    light: [0xffe4cc, 0x6a5a7a, 0xffc48a], glows: [[920, 210, 0.9], [1282, 210, 0.9], [1603, 210, 0.9]] },
  // BASE Gaming: lan house at night, neon purple and the wall's little lamps.
  base: { back: { w: 25.49, h: 4.99, z: -2.82, x: 0 }, floor: { w: 36, d: 17, z: 2.5 }, sky: 0x3e3f7f,
    light: [0xe0d0ff, 0x4a3070, 0xd8b0ff], glows: [[125, 358, 0.7], [413, 358, 0.7], [1319, 358, 0.7], [1553, 358, 0.7], [2053, 358, 0.7]] },
};
// The backdrop is drawn further back and bigger by the same factor (seen from the game's camera,
// CAM_Z in front, it covers the same view) so the whole painting fits the camera.
const BACK_Z = -5.6, CAM_Z = 10.5, PAINT_W = 2172 + 2 * 420;

function loadTex(url) {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.stageSurface = /_(floor|road)\./.test(url) ? 'floor' : 'back';
  return t;
}

export function buildPainted(arena, name) {
  const P = PAINTED[name], s = arena.scene;
  const k = (CAM_Z - BACK_Z) / (CAM_Z - P.back.z);
  const back = { w: P.back.w * k, h: P.back.h * k, x: P.back.x * k, z: BACK_Z };
  s.background = new THREE.Color(P.sky);
  s.fog = null;
  s.add(new THREE.HemisphereLight(P.light[0], P.light[1], 1.5));
  arena.sun.color.set(P.light[2]);
  arena.sun.intensity = 2.4;

  // Above the painting, for tall screens.
  const top = new THREE.Mesh(new THREE.PlaneGeometry(back.w * 1.6, 30), new THREE.MeshBasicMaterial({ color: P.sky }));
  top.position.set(back.x, back.h + 14.95, back.z - 0.1);
  s.add(top);
  // Unlit, so the painting keeps its own light.
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(back.w, back.h),
    new THREE.MeshBasicMaterial({ map: loadTex(`assets/stages/${name}_back.webp`) }));
  plane.position.set(back.x, back.h / 2, back.z);
  s.add(plane);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(P.floor.w, P.floor.d),
    new THREE.MeshBasicMaterial({ map: loadTex(`assets/stages/${name}_floor.webp`) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, P.floor.z);
  s.add(floor);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(P.floor.w, P.floor.d), new THREE.ShadowMaterial({ opacity: 0.3 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, 0.004, P.floor.z);
  shade.receiveShadow = true;
  s.add(shade);

  // The painting's lamps glow softly.
  const glow = glowTexture('rgba(255,214,140,0.8)');
  const ppm = PAINT_W / back.w;
  arena.painted = { glows: [] };
  for (const [px, py, size] of P.glows) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(back.x + (px + 420) / ppm - back.w / 2, back.h - py / ppm, back.z + 0.05);
    halo.scale.setScalar(size);
    s.add(halo);
    arena.painted.glows.push({ halo, size });
  }
}

export function updatePainted(a, dt, T) {
  for (const [i, g] of a.painted.glows.entries()) g.halo.scale.setScalar(g.size * (1 + Math.sin(T * 2.5 + i * 1.7) * 0.05));
}
