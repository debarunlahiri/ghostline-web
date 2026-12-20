import * as THREE from "three";

const RADIUS = 0.35;
/** Ledges lower than this are stepped up; higher than MAX are out of reach. */
const MIN_RISE = 0.45;
const MAX_RISE = 2.7;
const VAULT_RISE = 1.35;
/** How far ahead a ledge can be grabbed from. */
const GRAB = 0.55;

export interface Ledge {
  kind: "vault" | "climb";
  /** Height of the obstacle's top. */
  top: number;
  /** Where the feet end up. */
  end: THREE.Vector3;
}

function body(
  x: number,
  y: number,
  z: number,
  height: number,
  radius = RADIUS,
) {
  return new THREE.Box3(
    new THREE.Vector3(x - radius, y + 0.01, z - radius),
    new THREE.Vector3(x + radius, y + height, z + radius),
  );
}

const blocked = (box: THREE.Box3, solids: THREE.Box3[]) =>
  solids.some((solid) => solid.intersectsBox(box));

/** Looks for something in front that can be vaulted or climbed. */
export function findLedge(
  feet: THREE.Vector3,
  yaw: number,
  solids: THREE.Box3[],
): Ledge | null {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const probe = body(
    feet.x + fx * GRAB,
    feet.y + MIN_RISE,
    feet.z + fz * GRAB,
    MAX_RISE,
    0.2,
  );
  let top = -Infinity;
  for (const solid of solids)
    if (solid.intersectsBox(probe)) top = Math.max(top, solid.max.y);
  const rise = top - feet.y;
  if (!(rise > MIN_RISE && rise <= MAX_RISE)) return null;
  // Room to lift straight up before going over.
  if (blocked(body(feet.x, feet.y, feet.z, rise + 1.1), solids)) return null;

  const at = (distance: number, y: number) =>
    new THREE.Vector3(feet.x + fx * distance, y, feet.z + fz * distance);
  const clear = (point: THREE.Vector3, height: number) =>
    !blocked(body(point.x, point.y, point.z, height), solids);

  if (rise <= VAULT_RISE) {
    // Thin obstacles are cleared to the other side.
    for (const distance of [1.5, 1.9]) {
      const over = at(distance, feet.y);
      if (clear(over, 1.3) && clear(at(distance / 2, top), 0.9))
        return { kind: "vault", top, end: over };
    }
  }
  for (const distance of [0.85, 1.1]) {
    const onto = at(distance, top);
    const stands = blocked(body(onto.x, onto.y - 0.15, onto.z, 0.13), solids);
    if (stands && clear(onto, 1.3)) return { kind: "climb", top, end: onto };
  }
  return null;
}

/** A tall wall right beside the body. side is -1 for left, 1 for right. */
export function findWall(
  feet: THREE.Vector3,
  yaw: number,
  solids: THREE.Box3[],
) {
  for (const side of [-1, 1]) {
    const rx = Math.cos(yaw) * side;
    const rz = -Math.sin(yaw) * side;
    const point = new THREE.Vector3(
      feet.x + rx * (RADIUS + 0.25),
      feet.y + 1,
      feet.z + rz * (RADIUS + 0.25),
    );
    for (const { min, max } of solids) {
      // It must reach from below the knees to above the shoulders.
      if (max.y < feet.y + 1.5 || min.y > feet.y + 0.4) continue;
      if (
        point.x < min.x ||
        point.x > max.x ||
        point.z < min.z ||
        point.z > max.z
      )
        continue;
      // The face nearest the body gives the wall's direction.
      const faces: [number, THREE.Vector3][] = [
        [min.x - feet.x, new THREE.Vector3(-1, 0, 0)],
        [feet.x - max.x, new THREE.Vector3(1, 0, 0)],
        [min.z - feet.z, new THREE.Vector3(0, 0, -1)],
        [feet.z - max.z, new THREE.Vector3(0, 0, 1)],
      ];
      faces.sort((a, b) => b[0] - a[0]);
      return { side, normal: faces[0][1] };
    }
  }
  return null;
}
