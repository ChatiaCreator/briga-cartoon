// Projectiles (dog food bags). Integer physics, millimetres per frame.
import { WALL } from './fighter.js';

export function spawnProjectile(g, owner, p) {
  g.proj.push({
    id: g.nextProjId++, owner, kind: p.kind,
    x: p.x, y: p.y, vx: p.vx, vy: p.vy, g: p.g,
    move: p.move, fin: p.fin || 0, age: 0,
  });
  // Lets the view draw a muzzle flash and play the gunshot.
  if (p.kind === 'bullet') g.events.push({ t: 'shot', f: owner, x: p.x, y: p.y, dir: Math.sign(p.vx) });
}

export function stepProjectiles(g) {
  const keep = [];
  for (const p of g.proj) {
    p.age++;
    p.x += p.vx;
    p.y += p.vy;
    p.vy -= p.g;
    if (p.y <= 0) {
      g.events.push({ t: 'splash', x: p.x, kind: p.kind });
      continue;
    }
    if (Math.abs(p.x) > WALL + 1500) continue;
    keep.push(p);
  }
  g.proj = keep;
}

export function projectileBox(p) {
  if (p.kind === 'bullet') return [p.x - 120, p.y - 90, p.x + 120, p.y + 90];
  if (p.kind === 'screwdriver' || p.kind === 'chave' || p.kind === 'martelo') return [p.x - 200, p.y - 130, p.x + 200, p.y + 130];
  if (p.kind === 'golfe') return [p.x - 120, p.y - 120, p.x + 120, p.y + 120];
  if (p.kind === 'goma') return [p.x - 150, p.y - 150, p.x + 150, p.y + 150];
  if (p.kind === 'popup') return [p.x - 300, p.y - 220, p.x + 300, p.y + 220];
  if (p.kind === 'pneu') return [p.x - 250, p.y - 280, p.x + 250, p.y + 280];
  if (p.kind === 'algema') return [p.x - 160, p.y - 120, p.x + 160, p.y + 120];
  if (p.kind === 'muro') return [p.x - 700, p.y - 450, p.x + 700, p.y + 450];
  if (p.kind === 'chocolate') return [p.x - 260, p.y - 220, p.x + 260, p.y + 220];
  if (p.kind === 'bola') return [p.x - 200, p.y - 200, p.x + 200, p.y + 200];
  return [p.x - 180, p.y - 180, p.x + 180, p.y + 180];
}
