import * as THREE from "three";

const GRAVITY = 12;
const FUSE = 1.9;
export const BLAST_RADIUS = 6;

interface Grenade {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  fuse: number;
  friendly: boolean;
}

/** Bouncing grenades with a fuse. */
export class Grenades {
  private live: Grenade[] = [];
  private readonly geometry = new THREE.SphereGeometry(0.09, 10, 8);
  private readonly materials = {
    friendly: new THREE.MeshBasicMaterial({
      color: 0x5dff8a,
      toneMapped: false,
    }),
    enemy: new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }),
  };

  constructor(private readonly scene: THREE.Scene) {}

  throw(from: THREE.Vector3, velocity: THREE.Vector3, friendly: boolean) {
    const mesh = new THREE.Mesh(
      this.geometry,
      this.materials[friendly ? "friendly" : "enemy"],
    );
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.live.push({ mesh, velocity: velocity.clone(), fuse: FUSE, friendly });
  }

  /** The closest enemy grenade to a point, for the HUD warning. */
  threat(point: THREE.Vector3) {
    let closest: THREE.Vector3 | null = null;
    let gap = BLAST_RADIUS + 2;
    for (const { mesh, friendly } of this.live) {
      const distance = mesh.position.distanceTo(point);
      if (!friendly && distance < gap) {
        gap = distance;
        closest = mesh.position;
      }
    }
    return closest;
  }

  update(
    dt: number,
    solids: THREE.Box3[],
    explode: (at: THREE.Vector3, friendly: boolean) => void,
  ) {
    this.live = this.live.filter((grenade) => {
      grenade.fuse -= dt;
      const { mesh, velocity } = grenade;
      velocity.y -= GRAVITY * dt;
      // One axis at a time, so each bounce reflects the right way.
      for (const axis of ["x", "y", "z"] as const) {
        const before = mesh.position[axis];
        mesh.position[axis] += velocity[axis] * dt;
        if (solids.some((solid) => solid.containsPoint(mesh.position))) {
          mesh.position[axis] = before;
          velocity[axis] *= -0.4;
          if (axis === "y") {
            velocity.x *= 0.7;
            velocity.z *= 0.7;
          }
        }
      }
      // Blink faster as the fuse runs down.
      mesh.scale.setScalar(
        Math.sin((FUSE - grenade.fuse) ** 2 * 9) > 0 ? 1.5 : 1,
      );
      if (grenade.fuse > 0) return true;
      mesh.removeFromParent();
      explode(mesh.position, grenade.friendly);
      return false;
    });
  }

  clear() {
    for (const { mesh } of this.live) mesh.removeFromParent();
    this.live = [];
  }

  dispose() {
    this.clear();
    this.geometry.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
  }
}
