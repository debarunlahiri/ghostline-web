import * as THREE from "three";

/** Where the straight line from one point to another first meets a solid. */
export function firstBlock(
  from: THREE.Vector3,
  to: THREE.Vector3,
  solids: THREE.Box3[],
): { point: THREE.Vector3; solid: THREE.Box3; distance: number } | null {
  const direction = to.clone().sub(from);
  let distance = direction.length();
  const ray = new THREE.Ray(from, direction.normalize());
  const point = new THREE.Vector3();
  let block = null;
  for (const solid of solids) {
    if (!ray.intersectBox(solid, point)) continue;
    const d = point.distanceTo(from);
    if (d >= distance) continue;
    distance = d;
    block = { point: point.clone(), solid, distance };
  }
  return block;
}

export function hasLineOfSight(
  from: THREE.Vector3,
  to: THREE.Vector3,
  solids: THREE.Box3[],
): boolean {
  return !firstBlock(from, to, solids);
}
