import * as THREE from "three";

const GRAVITY = 12;
const FUSE = 1.9;
export const BLAST_RADIUS = 6;

/** The marks along the predicted path, and the time between them. */
const MARKS = 40;
const STEP = 1 / 60;

/** Moves a grenade on by one step, bouncing off whatever it meets. */
function fly(
  position: THREE.Vector3,
  velocity: THREE.Vector3,
  dt: number,
  solids: THREE.Box3[],
) {
  let struck = false;
  velocity.y -= GRAVITY * dt;
  // One axis at a time, so each bounce reflects the right way.
  for (const axis of ["x", "y", "z"] as const) {
    const before = position[axis];
    position[axis] += velocity[axis] * dt;
    if (solids.some((solid) => solid.containsPoint(position))) {
      struck = true;
      position[axis] = before;
      velocity[axis] *= -0.4;
      if (axis === "y") {
        velocity.x *= 0.7;
        velocity.z *= 0.7;
      }
    }
  }
  return struck;
}

interface Grenade {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  fuse: number;
  friendly: boolean;
  /** Set for a launcher shell: goes off on the first thing it meets. */
  hits?: (point: THREE.Vector3) => boolean;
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

  /** The arc shown while a throw is being lined up. */
  private readonly preview = new THREE.Group();
  private readonly marks: THREE.Mesh[] = [];
  private readonly landing = new THREE.Group();
  private readonly previewMaterial = new THREE.MeshBasicMaterial({
    color: 0x7dffb0,
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });

  constructor(private readonly scene: THREE.Scene) {
    for (let i = 0; i < MARKS; i++) {
      const mark = new THREE.Mesh(this.geometry, this.previewMaterial);
      mark.scale.setScalar(0.4);
      this.marks.push(mark);
    }
    // A bright spot where it goes off, and a faint ring as wide as the blast.
    const spot = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.34, 32),
      this.previewMaterial,
    );
    const reach = new THREE.Mesh(
      new THREE.RingGeometry(BLAST_RADIUS - 0.08, BLAST_RADIUS, 64),
      new THREE.MeshBasicMaterial({
        color: 0x7dffb0,
        transparent: true,
        opacity: 0.25,
        toneMapped: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    spot.rotation.x = reach.rotation.x = -Math.PI / 2;
    this.landing.add(spot, reach);
    this.preview.add(...this.marks, this.landing);
    this.preview.visible = false;
    for (const child of [...this.marks, spot]) child.renderOrder = 9;
    scene.add(this.preview);
  }

  /** Draws where a throw would go, up to where it would explode. */
  showPath(from: THREE.Vector3, velocity: THREE.Vector3, solids: THREE.Box3[]) {
    const position = from.clone();
    const speed = velocity.clone();
    const steps = Math.round(FUSE / STEP);
    let shown = 0;
    for (let i = 1; i <= steps; i++) {
      fly(position, speed, STEP, solids);
      if (i % Math.ceil(steps / MARKS) === 0 && shown < MARKS)
        this.marks[shown++].position.copy(position);
    }
    this.marks.forEach((mark, i) => (mark.visible = i < shown));
    this.landing.position.copy(position);
    this.preview.visible = true;
  }

  hidePath() {
    this.preview.visible = false;
  }

  throw(
    from: THREE.Vector3,
    velocity: THREE.Vector3,
    friendly: boolean,
    hits?: (point: THREE.Vector3) => boolean,
  ) {
    const mesh = new THREE.Mesh(
      this.geometry,
      this.materials[friendly ? "friendly" : "enemy"],
    );
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.live.push({
      mesh,
      velocity: velocity.clone(),
      fuse: hits ? 4 : FUSE,
      friendly,
      hits,
    });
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
      if (grenade.hits) {
        // Small steps, so a fast shell cannot skip through a thin wall.
        for (let left = dt; left > 0; left -= 1 / 180) {
          const struck = fly(
            mesh.position,
            velocity,
            Math.min(left, 1 / 180),
            solids,
          );
          if (struck || grenade.hits(mesh.position)) grenade.fuse = 0;
          if (grenade.fuse <= 0) break;
        }
      } else fly(mesh.position, velocity, dt, solids);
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
    this.hidePath();
  }

  dispose() {
    this.clear();
    this.preview.removeFromParent();
    this.previewMaterial.dispose();
    for (const ring of this.landing.children as THREE.Mesh[]) {
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    }
    this.geometry.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
  }
}
