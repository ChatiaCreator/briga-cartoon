import * as THREE from 'three';

// Keep the outer vertices of each contact bone on this skin. Sampling
// only this subset follows the flex of the shoe or palm at render time.
export function contactSamples(mesh, pattern) {
  const { position, skinIndex } = mesh.geometry.attributes;
  const directions = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x || y || z) directions.push(new THREE.Vector3(x, y, z));
      }
    }
  }
  const groups = mesh.skeleton.bones.map(bone => pattern.test(bone.name)
    ? directions.map(axis => ({ axis, distance: -Infinity })) : null);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const group = groups[skinIndex.getX(i)];
    if (!group) continue;
    point.fromBufferAttribute(position, i);
    for (const sample of group) {
      const distance = point.dot(sample.axis);
      if (distance > sample.distance) {
        sample.distance = distance;
        sample.index = i;
      }
    }
  }
  const indices = new Set();
  for (const group of groups) {
    if (!group) continue;
    for (const sample of group) {
      if (sample.index != null) indices.add(sample.index);
    }
  }
  return [...indices];
}

const vertex = new THREE.Vector3();

export function contactHeight(c, samples) {
  let lowest = Infinity;
  for (const index of samples) {
    c.mesh.getVertexPosition(index, vertex);
    lowest = Math.min(lowest, vertex.applyMatrix4(c.mesh.matrixWorld).y);
  }
  return lowest - c.root.matrixWorld.elements[13];
}

// Compute after blending, relative to the fighter's own origin. The simulation
// supplies jump height separately. Only pull down poses that require support.
export function supportFeet(c, pose) {
  if (!pose.floor || !c.soles.length) return;
  c.root.updateMatrixWorld(true);
  const height = contactHeight(c, c.soles);
  if (pose.jumpLift && height > 0) {
    // Preserve the clip's takeoff while bringing its landing back to the arena.
    const { scale, landFrom, landAt } = pose.jumpLift;
    const airborne = 1 - THREE.MathUtils.smoothstep(pose.clipTime, landFrom, landAt);
    c.tilt.position.y += height * (scale * airborne - 1);
    return;
  }
  const planted = pose.floor === 'plant';
  const pull = pose.floorPull ?? (pose.plantHands ? 0.25 : 0.08);
  const correction = planted ? THREE.MathUtils.clamp(-height, -pull, 0.4) : THREE.MathUtils.clamp(-height, 0, 0.2);
  c.tilt.position.y += correction;
}
