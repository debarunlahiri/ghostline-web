import * as THREE from "three";
import { METAL, SUBSTANCE } from "../level/types";
import type { Effects } from "../effects";
import type { HitZone } from "../config";
import type { Actor } from "./actors";
import {
  advance,
  kineticEnergy,
  launch,
  penetrationCost,
  rotationalEnergy,
  spinRate,
  type Air,
  type Load,
  type Projectile,
} from "./physics";

/** Seconds per integration step, small enough for a fast round. */
const STEP = 1 / 480;
const MAX_SECONDS = 5;
/** Sine of the steepest angle at which a bullet still skips off hard ground. */
const GRAZE = 0.2;

interface Bullet extends Projectile {
  origin: THREE.Vector3;
  /** Walls gone through or skipped off so far. */
  deflections: number;
}

export interface Impact {
  actor: Actor | null;
  zone: HitZone;
  point: THREE.Vector3;
  origin: THREE.Vector3;
  distance: number;
  /** Speed on arrival, its Mach number, and seconds in the air. */
  speed: number;
  mach: number;
  time: number;
  /** ½mv² plus ½Iω², joules. */
  energy: number;
  spin: number;
  /** The round that struck. */
  load: Load;
  /** It had already gone through or off something. */
  deflected: boolean;
}

const speedOf = ({ velocity: v }: Projectile) => Math.hypot(v.x, v.y, v.z);

/** Bullets in flight: real drag, spin and weather, and no random spread. */
export class SniperBallistics {
  private bullets: Bullet[] = [];
  private readonly raycaster = new THREE.Raycaster();

  constructor(
    private readonly effects: Effects,
    private readonly air: Air,
  ) {}

  get inFlight() {
    return this.bullets.length;
  }

  fire(
    load: Load,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    wind: THREE.Vector3,
  ) {
    this.bullets.push({
      ...launch(load, origin, direction, wind),
      origin: origin.clone(),
      deflections: 0,
    });
  }

  clear() {
    this.bullets = [];
  }

  update(
    dt: number,
    wind: THREE.Vector3,
    solids: THREE.Box3[],
    actors: Actor[],
    onImpact: (impact: Impact) => void,
    /** A supersonic round passing along this stretch cracks as it goes. */
    onPass: (
      from: THREE.Vector3,
      to: THREE.Vector3,
      origin: THREE.Vector3,
    ) => void,
  ) {
    if (this.bullets.length === 0) return;
    this.bullets = this.bullets.filter((bullet) => {
      let left = dt;
      while (left > 1e-6) {
        // Four integration steps to each collision test.
        const { x, y, z } = bullet.position;
        for (let i = 0; i < 4 && left > 1e-6; i++) {
          const step = Math.min(STEP, left);
          advance(bullet, wind, this.air, step);
          left -= step;
        }
        const from = new THREE.Vector3(x, y, z);
        if (this.sweep(bullet, from, solids, actors, onImpact, onPass))
          return false;
      }
      return bullet.age < MAX_SECONDS && bullet.position.y > -5;
    });
  }

  /** Tests one stretch of flight. True when the bullet stops in it. */
  private sweep(
    bullet: Bullet,
    from: THREE.Vector3,
    solids: THREE.Box3[],
    actors: Actor[],
    onImpact: (impact: Impact) => void,
    onPass: (
      from: THREE.Vector3,
      to: THREE.Vector3,
      origin: THREE.Vector3,
    ) => void,
  ) {
    const to = new THREE.Vector3().copy(bullet.position);
    const direction = to.clone().sub(from);
    const length = direction.length();
    if (length === 0) return false;
    direction.divideScalar(length);
    const ray = new THREE.Ray(from, direction);

    let distance = length;
    let struck: THREE.Box3 | null = null;
    const point = new THREE.Vector3();
    for (const solid of solids) {
      // The one just come out of is not struck again.
      if (solid.containsPoint(from)) continue;
      if (!ray.intersectBox(solid, point)) continue;
      const d = point.distanceTo(from);
      if (d <= distance) {
        distance = d;
        struck = solid;
      }
    }

    // Only those near this stretch are worth testing part by part.
    const segment = new THREE.Line3(from, to);
    const close = new THREE.Vector3();
    const meshes = actors.flatMap((actor) => {
      const chest = actor.chest;
      if (segment.closestPointToPoint(chest, true, close).distanceTo(chest) > 2)
        return [];
      actor.group.updateMatrixWorld(true);
      return actor.hitMeshes;
    });
    this.raycaster.set(from, direction);
    this.raycaster.far = distance;
    const hit = this.raycaster.intersectObjects(meshes, false)[0];

    const end = hit ? hit.point.clone() : ray.at(distance, new THREE.Vector3());
    // Only a faint ripple of disturbed air, seen through the glass, shows the
    // bullet's path. It is not a tracer round.
    if (from.distanceTo(bullet.origin) > 20)
      this.effects.tracer(from, end, "vapour", 0.9);
    const speed = speedOf(bullet);
    // Told after any hit, so that a target is judged as it was before the shot.
    const pass = () => {
      if (speed > this.air.speedOfSound) onPass(from, end, bullet.origin);
    };
    if (!hit && !struck) {
      pass();
      return false;
    }

    const { cartridge } = bullet.load;
    const omega = spinRate(cartridge, bullet.load.velocity, bullet.age);
    const moving = kineticEnergy(cartridge.mass, speed);
    onImpact({
      load: bullet.load,
      actor: hit ? (hit.object.userData.bot as Actor) : null,
      zone: hit ? (hit.object.userData.zone as HitZone) : "body",
      point: end,
      origin: bullet.origin,
      distance: end.distanceTo(bullet.origin),
      speed,
      mach: speed / this.air.speedOfSound,
      time: bullet.age,
      energy: moving + rotationalEnergy(cartridge, omega),
      spin: omega / (2 * Math.PI),
      deflected: bullet.deflections > 0,
    });
    pass();

    if (hit) {
      // A brief mist, thrown on in the direction of the shot.
      for (let i = 0; i < 3; i++)
        this.effects.puff(
          end,
          direction
            .clone()
            .multiplyScalar(1 + i)
            .add(new THREE.Vector3(0, 0.3, 0)),
          0.7,
          0x6e0b0b,
        );
      return true;
    }

    const solid = struck!;
    const substance = SUBSTANCE.get(solid) ?? "concrete";
    const normal = faceNormal(end, solid);
    this.effects.wallHit(end, normal, METAL.has(solid));
    // A splash big enough to spot from a long way off.
    for (let i = 0; i < 4; i++)
      this.effects.puff(
        end.clone().addScaledVector(normal, 0.2 + i * 0.25),
        normal.clone().multiplyScalar(0.8),
        0.6,
      );
    if (bullet.deflections >= 2) return true;

    // A shallow strike on something hard skips off with much of its speed gone.
    const into = -direction.dot(normal);
    if (into < GRAZE && !["earth", "wood", "sand"].includes(substance)) {
      const away = direction
        .clone()
        .reflect(normal)
        .multiplyScalar(speed * 0.5);
      this.carryOn(bullet, end.clone().addScaledVector(normal, 0.02), away);
      return false;
    }

    // Otherwise it goes through, if it has the energy to push all the way.
    const exit = farSide(end, direction, solid);
    const cost = penetrationCost(cartridge, substance, exit.distanceTo(end));
    if (moving <= cost + 50) return true;
    const slowed = Math.sqrt((2 * (moving - cost)) / cartridge.mass);
    const out = exit.clone().addScaledVector(direction, 0.02);
    this.effects.wallHit(out, direction, METAL.has(solid));
    this.carryOn(bullet, out, direction.clone().multiplyScalar(slowed));
    return false;
  }

  private carryOn(
    bullet: Bullet,
    from: THREE.Vector3,
    velocity: THREE.Vector3,
  ) {
    bullet.position = { x: from.x, y: from.y, z: from.z };
    bullet.velocity = { x: velocity.x, y: velocity.y, z: velocity.z };
    bullet.deflections += 1;
  }
}

/** Where a ray that entered a box at `entry` comes out of it. */
function farSide(
  entry: THREE.Vector3,
  direction: THREE.Vector3,
  box: THREE.Box3,
) {
  let distance = Infinity;
  for (const axis of ["x", "y", "z"] as const) {
    const d = direction[axis];
    if (Math.abs(d) < 1e-9) continue;
    const face = d > 0 ? box.max[axis] : box.min[axis];
    distance = Math.min(distance, Math.max(0, (face - entry[axis]) / d));
  }
  return entry.clone().addScaledVector(direction, distance);
}

/** Outward normal of the box face the point lies on. */
function faceNormal(point: THREE.Vector3, box: THREE.Box3) {
  const normal = new THREE.Vector3();
  let best = Infinity;
  for (const axis of ["x", "y", "z"] as const) {
    for (const [face, sign] of [
      [box.min[axis], -1],
      [box.max[axis], 1],
    ]) {
      const gap = Math.abs(point[axis] - face);
      if (gap < best) {
        best = gap;
        normal.set(0, 0, 0)[axis] = sign;
      }
    }
  }
  return normal;
}
