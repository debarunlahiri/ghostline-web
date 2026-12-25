import * as THREE from "three";
import { glowTexture } from "./disco";

const SPARKS = 110;
/** Seconds a rocket climbs before it bursts, and a burst then lasts. */
const BURST_LIFE = 1.6;
const GRAVITY = 3.2;
/** Seconds of travel drawn behind each spark. */
const TAIL = 0.09;

interface Shell {
  from: THREE.Vector3;
  at: THREE.Vector3;
  climb: number;
  age: number;
  velocities: Float32Array;
  heads: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  tails: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
}

/** Rockets that climb and open into balls of glowing, falling sparks. */
export class Fireworks {
  private shells: Shell[] = [];
  private readonly spot = glowTexture();

  constructor(private readonly scene: THREE.Scene) {}

  /** It bursts at `at`, `climb` seconds from now. */
  launch(from: THREE.Vector3, at: THREE.Vector3, hue: number, climb: number) {
    const colours = new Float32Array(SPARKS * 3);
    const tailColours = new Float32Array(SPARKS * 6);
    const velocities = new Float32Array(SPARKS * 3);
    const colour = new THREE.Color();
    for (let i = 0; i < SPARKS; i++) {
      // Mostly one colour, flecked with a second.
      colour.setHSL((hue + (i % 4 === 0 ? 0.12 : 0)) % 1, 1, 0.6);
      colour.multiplyScalar(2);
      colour.toArray(colours, i * 3);
      colour.toArray(tailColours, i * 6);
      new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(9.5 * (0.75 + Math.random() * 0.3))
        .toArray(velocities, i * 3);
    }
    const geometry = (count: number, tint: Float32Array) => {
      const made = new THREE.BufferGeometry();
      made.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(count * 3), 3),
      );
      made.setAttribute("color", new THREE.BufferAttribute(tint, 3));
      return made;
    };
    const look = {
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    };
    const heads = new THREE.Points(
      geometry(SPARKS, colours),
      new THREE.PointsMaterial({ ...look, map: this.spot, size: 0.9 }),
    );
    const tails = new THREE.LineSegments(
      geometry(SPARKS * 2, tailColours),
      new THREE.LineBasicMaterial(look),
    );
    // Their points move, so the bounds three.js works out would be stale.
    heads.frustumCulled = tails.frustumCulled = false;
    this.scene.add(heads, tails);
    const shell = {
      from: from.clone(),
      at: at.clone(),
      climb,
      age: 0,
      velocities,
      heads,
      tails,
    };
    this.place(shell);
    this.shells.push(shell);
  }

  update(dt: number) {
    this.shells = this.shells.filter((shell) => {
      shell.age += dt;
      if (shell.age < shell.climb + BURST_LIFE) {
        this.place(shell);
        return true;
      }
      this.remove(shell);
      return false;
    });
  }

  clear() {
    for (const shell of this.shells) this.remove(shell);
    this.shells = [];
  }

  dispose() {
    this.clear();
    this.spot.dispose();
  }

  /** Puts every spark where it belongs at the shell's age. */
  private place({ from, at, climb, age, velocities, heads, tails }: Shell) {
    const head = heads.geometry.attributes.position as THREE.BufferAttribute;
    const tail = tails.geometry.attributes.position as THREE.BufferAttribute;
    const climbing = age < climb;
    const since = age - climb;
    const rise = (t: number) =>
      new THREE.Vector3().lerpVectors(
        from,
        at,
        1 - (1 - THREE.MathUtils.clamp(t / climb, 0, 1)) ** 2,
      );
    for (let i = 0; i < SPARKS; i++) {
      let now: THREE.Vector3;
      let before: THREE.Vector3;
      if (climbing) {
        // On the way up they are all one rocket.
        now = rise(age);
        before = rise(age - TAIL * 2);
      } else {
        const [x, y, z] = velocities.subarray(i * 3, i * 3 + 3);
        const spread = (t: number) => {
          // Air drag: quick to open, then hanging and falling.
          const reach = (1 - Math.exp(-2.2 * Math.max(0, t))) / 2.2;
          return new THREE.Vector3(
            at.x + x * reach * 1.8,
            at.y + y * reach * 1.8 - (GRAVITY * t * t) / 2,
            at.z + z * reach * 1.8,
          );
        };
        now = spread(since);
        before = spread(since - TAIL);
      }
      head.setXYZ(i, now.x, now.y, now.z);
      tail.setXYZ(i * 2, now.x, now.y, now.z);
      tail.setXYZ(i * 2 + 1, before.x, before.y, before.z);
    }
    head.needsUpdate = tail.needsUpdate = true;
    const fade = climbing ? 1 : 1 - (since / BURST_LIFE) ** 2;
    heads.material.opacity = fade;
    tails.material.opacity = fade * 0.6;
    heads.material.size = climbing ? 0.7 : 0.5 + 0.55 * fade;
  }

  private remove({ heads, tails }: Shell) {
    for (const object of [heads, tails]) {
      object.removeFromParent();
      object.geometry.dispose();
      object.material.dispose();
    }
  }
}
