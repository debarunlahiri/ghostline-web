import * as THREE from "three";
import type { HitZone } from "./config";

/**
 * A jointed humanoid. The rig faces +z, stands on y = 0, and its right side is
 * -x. Legs and arms are solved with two-bone IK, so feet and hands go exactly
 * where a pose asks them to.
 */

export const THIGH = 0.45;
export const SHIN = 0.45;
export const UPPER_ARM = 0.31;
export const FOREARM = 0.3;
/** Height of the ankle joint when the sole is on the ground. */
export const ANKLE = 0.08;

const HIP_X = 0.11;
const HIP_Y = -0.02;
const SPINE_Y = 0.08;
const CHEST_Y = 0.22;
const SHOULDER = new THREE.Vector3(0.21, 0.19, 0);

/** Where a gun is held, in the gun's own space. */
export interface Grips {
  right: THREE.Vector3;
  left: THREE.Vector3;
  muzzle: THREE.Vector3;
}

/** Everything the animator decides for one frame. Positions are in metres. */
export class Pose {
  /** Hips, in rig space. */
  readonly hips = new THREE.Vector3(0, 0.95, 0);
  readonly hipsRot = new THREE.Vector3();
  readonly spine = new THREE.Vector3();
  readonly chest = new THREE.Vector3();
  readonly head = new THREE.Vector3();
  /** Ankles, in rig space. */
  readonly footL = new THREE.Vector3(HIP_X, ANKLE, 0);
  readonly footR = new THREE.Vector3(-HIP_X, ANKLE, 0);
  /** x: left foot pitch, y: right foot pitch. */
  readonly feet = new THREE.Vector2();
  /** Wrists and gun, in chest space. */
  readonly handL = new THREE.Vector3(0.25, -0.3, 0.1);
  readonly handR = new THREE.Vector3(-0.25, -0.3, 0.1);
  readonly gun = new THREE.Vector3(-0.1, 0.08, 0.16);
  readonly gunRot = new THREE.Vector3();
  /** Whole-body forward rotation, for rolls. */
  spin = 0;

  copy(other: Pose) {
    for (const key of VECTORS) this[key].copy(other[key]);
    this.feet.copy(other.feet);
    this.spin = other.spin;
    return this;
  }

  lerp(to: Pose, t: number) {
    for (const key of VECTORS) this[key].lerp(to[key], t);
    this.feet.lerp(to.feet, t);
    this.spin += (to.spin - this.spin) * t;
    return this;
  }
}

const VECTORS = [
  "hips",
  "hipsRot",
  "spine",
  "chest",
  "head",
  "footL",
  "footR",
  "handL",
  "handR",
  "gun",
  "gunRot",
] as const;

const capsule = (radius: number, length: number) =>
  new THREE.CapsuleGeometry(radius, length, 3, 10);

const geometries = {
  head: new THREE.SphereGeometry(0.135, 18, 14),
  helmet: new THREE.SphereGeometry(
    0.152,
    18,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.55,
  ),
  visor: new THREE.BoxGeometry(0.19, 0.045, 0.04),
  neck: new THREE.CylinderGeometry(0.052, 0.062, 0.1, 10),
  chest: capsule(0.17, 0.12),
  vest: new THREE.BoxGeometry(0.34, 0.25, 0.27),
  pack: new THREE.BoxGeometry(0.24, 0.26, 0.11),
  waist: capsule(0.12, 0.1),
  hips: capsule(0.125, 0.11),
  shoulder: new THREE.SphereGeometry(0.09, 12, 8),
  upperArm: capsule(0.063, UPPER_ARM - 0.08),
  forearm: capsule(0.052, FOREARM - 0.07),
  hand: new THREE.BoxGeometry(0.075, 0.09, 0.085),
  thigh: capsule(0.085, THIGH - 0.11),
  shin: capsule(0.066, SHIN - 0.09),
  knee: new THREE.BoxGeometry(0.1, 0.1, 0.06),
  foot: new THREE.BoxGeometry(0.13, 0.09, 0.27),
  armband: new THREE.CylinderGeometry(0.074, 0.074, 0.09, 10),
  skirt: new THREE.CylinderGeometry(0.15, 0.27, 0.56, 12),
  cap: new THREE.CylinderGeometry(0.11, 0.16, 0.07, 12),
  scarf: new THREE.CylinderGeometry(0.09, 0.13, 0.1, 10),
  bag: new THREE.BoxGeometry(0.12, 0.26, 0.24),
  beret: new THREE.CylinderGeometry(0.16, 0.13, 0.06, 12),
};

export interface RigMaterials {
  cloth: THREE.Material;
  armour: THREE.Material;
  trim: THREE.Material;
  /** Bare face and hands; cloth covers them when unset. */
  skin?: THREE.Material;
}

interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
}

const DOWN = new THREE.Vector3(0, -1, 0);

export class Rig {
  readonly root = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];
  readonly gunMount = new THREE.Group();
  private readonly tumble = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly spine = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly legL: Limb;
  private readonly legR: Limb;
  private readonly armL: Limb;
  private readonly armR: Limb;

  /**
   * legsOnly builds just the lower body, for the player's own view. A civilian
   * wears no armour, pack or visor, and `armour` colours their hair.
   */
  constructor(
    materials: RigMaterials,
    owner: unknown,
    legsOnly = false,
    civilian = false,
  ) {
    const part = (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      zone: HitZone | null,
      x = 0,
      y = 0,
      z = 0,
    ) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      if (zone) {
        mesh.userData.zone = zone;
        mesh.userData.bot = owner;
        this.hitMeshes.push(mesh);
      }
      return mesh;
    };
    const { cloth, armour, trim, skin = cloth } = materials;

    // The tumble group pivots near the waist so a roll turns about the middle.
    this.tumble.position.y = 0.55;
    this.body.position.y = -0.55;
    this.root.add(this.tumble);
    this.tumble.add(this.body);
    this.body.add(this.hips);

    part(this.hips, geometries.hips, cloth, "body").rotation.z = Math.PI / 2;

    const leg = (side: number): Limb => {
      const upper = new THREE.Group();
      upper.position.set(side * HIP_X, HIP_Y, 0);
      const lower = new THREE.Group();
      lower.position.y = -THIGH;
      const end = new THREE.Group();
      end.position.y = -SHIN;
      this.hips.add(upper);
      upper.add(lower);
      lower.add(end);
      part(upper, geometries.thigh, cloth, "legs", 0, -THIGH / 2, 0);
      part(lower, geometries.shin, cloth, "legs", 0, -SHIN / 2, 0);
      if (!civilian)
        part(lower, geometries.knee, armour, "legs", 0, -0.03, 0.055);
      part(end, geometries.foot, trim, "legs", 0, -ANKLE + 0.045, 0.055);
      return { upper, lower, end };
    };
    this.legL = leg(1);
    this.legR = leg(-1);

    this.spine.position.y = SPINE_Y;
    this.chest.position.y = CHEST_Y;
    this.head.position.y = 0.3;
    this.hips.add(this.spine);
    this.spine.add(this.chest);
    this.chest.add(this.head);

    const arm = (side: number): Limb => {
      const upper = new THREE.Group();
      upper.position.set(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
      const lower = new THREE.Group();
      lower.position.y = -UPPER_ARM;
      const end = new THREE.Group();
      end.position.y = -FOREARM;
      this.chest.add(upper);
      upper.add(lower);
      lower.add(end);
      if (!legsOnly) {
        part(upper, geometries.shoulder, civilian ? cloth : armour, "body");
        part(upper, geometries.upperArm, cloth, "body", 0, -UPPER_ARM / 2, 0);
        part(lower, geometries.forearm, cloth, "body", 0, -FOREARM / 2, 0);
        part(end, geometries.hand, materials.skin ?? trim, "body", 0, -0.02, 0);
      }
      return { upper, lower, end };
    };
    this.armL = arm(1);
    this.armR = arm(-1);

    if (!legsOnly) {
      part(this.spine, geometries.waist, cloth, "body", 0, 0.08, 0);
      part(this.chest, geometries.chest, cloth, "body", 0, 0.08, 0).scale.set(
        1.1,
        1,
        0.75,
      );
      if (!civilian) {
        part(this.chest, geometries.vest, armour, "body", 0, 0.07, 0.005);
        part(this.chest, geometries.pack, trim, "body", 0, 0.07, -0.17);
        part(this.head, geometries.visor, trim, null, 0, 0.085, 0.125);
      }
      part(this.chest, geometries.neck, skin, "body", 0, 0.25, 0);
      part(this.head, geometries.head, skin, "head", 0, 0.07, 0);
      part(this.head, geometries.helmet, armour, "head", 0, 0.09, 0);
      this.chest.add(this.gunMount);
    }
  }

  /**
   * Straps a bomb suit over the body: slabs of plate that can be shot, and
   * lights that cannot.
   */
  bulk(armour: THREE.Material, glow: THREE.Material, owner: unknown) {
    const plate = (
      parent: THREE.Object3D,
      size: [number, number, number],
      at: [number, number, number],
      zone: HitZone,
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), armour);
      mesh.position.set(...at);
      mesh.userData.zone = zone;
      mesh.userData.bot = owner;
      parent.add(mesh);
      this.hitMeshes.push(mesh);
    };
    const light = (
      parent: THREE.Object3D,
      size: [number, number, number],
      at: [number, number, number],
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), glow);
      mesh.position.set(...at);
      parent.add(mesh);
    };
    // Breastplate, back tank and a high collar round the neck.
    plate(this.chest, [0.46, 0.34, 0.1], [0, 0.07, 0.16], "body");
    plate(this.chest, [0.4, 0.4, 0.18], [0, 0.08, -0.24], "body");
    plate(this.chest, [0.34, 0.1, 0.3], [0, 0.26, -0.02], "body");
    plate(this.spine, [0.36, 0.14, 0.3], [0, 0.04, 0], "body");
    light(this.chest, [0.1, 0.1, 0.02], [0, 0.08, 0.22]);
    for (const [arm, side] of [
      [this.armL, 1],
      [this.armR, -1],
    ] as const) {
      plate(arm.upper, [0.24, 0.16, 0.26], [side * 0.05, 0.02, 0], "body");
      plate(arm.lower, [0.14, 0.2, 0.14], [0, -0.14, 0], "body");
    }
    for (const leg of [this.legL, this.legR]) {
      plate(leg.upper, [0.2, 0.26, 0.2], [0, -0.2, 0.02], "legs");
      plate(leg.lower, [0.17, 0.3, 0.17], [0, -0.26, 0.02], "legs");
    }
    plate(this.hips, [0.22, 0.2, 0.08], [0, -0.1, 0.13], "body");
    // A closed helmet with a slit that shows where it is looking.
    plate(this.head, [0.3, 0.2, 0.08], [0, 0.04, 0.12], "head");
    plate(this.head, [0.34, 0.08, 0.32], [0, 0.2, 0], "head");
    light(this.head, [0.2, 0.035, 0.02], [0, 0.085, 0.17]);
  }

  /**
   * Clothes and kit that set one person apart from the next at a distance.
   * None of it can be shot.
   */
  dress(
    item: "skirt" | "cap" | "scarf" | "bag" | "beret",
    material: THREE.Material,
  ) {
    const mesh = new THREE.Mesh(geometries[item], material);
    if (item === "skirt") {
      mesh.position.y = -0.28;
      this.hips.add(mesh);
    } else if (item === "bag") {
      mesh.position.set(0.26, -0.02, -0.04);
      this.spine.add(mesh);
    } else if (item === "scarf") {
      mesh.position.set(0, 0.22, 0);
      this.chest.add(mesh);
    } else {
      mesh.position.set(
        0,
        item === "cap" ? 0.2 : 0.21,
        item === "cap" ? 0.05 : 0,
      );
      this.head.add(mesh);
    }
  }

  /** A band round each upper arm, to tell one side from the other. */
  armband(material: THREE.Material) {
    for (const arm of [this.armL, this.armR]) {
      const band = new THREE.Mesh(geometries.armband, material);
      band.position.y = -0.1;
      arm.upper.add(band);
    }
  }

  apply(pose: Pose) {
    this.tumble.rotation.x = pose.spin;
    this.hips.position.copy(pose.hips);
    this.hips.rotation.set(pose.hipsRot.x, pose.hipsRot.y, pose.hipsRot.z);
    this.spine.rotation.set(pose.spine.x, pose.spine.y, pose.spine.z);
    this.chest.rotation.set(pose.chest.x, pose.chest.y, pose.chest.z);
    this.head.rotation.set(pose.head.x, pose.head.y, pose.head.z);
    this.gunMount.position.copy(pose.gun);
    this.gunMount.rotation.set(pose.gunRot.x, pose.gunRot.y, pose.gunRot.z);

    // Legs solve in rig space, under the rotated hips.
    const turn = this.hips.quaternion;
    for (const [limb, side, foot, pitch] of [
      [this.legL, 1, pose.footL, pose.feet.x],
      [this.legR, -1, pose.footR, pose.feet.y],
    ] as const) {
      const hip = new THREE.Vector3(side * HIP_X, HIP_Y, 0)
        .applyQuaternion(turn)
        .add(pose.hips);
      // Knees point the way the hips face, turned slightly out.
      const pole = new THREE.Vector3(side * 0.12, 0, 1).applyQuaternion(turn);
      const bend = solve(limb, hip, foot, THIGH, SHIN, pole, turn);
      // Keep the sole at the asked pitch whatever the leg is doing.
      const sole = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pitch, pose.hipsRot.y, 0, "YXZ"),
      );
      limb.end.quaternion.copy(bend.invert().multiply(sole));
    }

    // Arms solve in chest space.
    for (const [limb, side, hand] of [
      [this.armL, 1, pose.handL],
      [this.armR, -1, pose.handR],
    ] as const) {
      const shoulder = new THREE.Vector3(
        side * SHOULDER.x,
        SHOULDER.y,
        SHOULDER.z,
      );
      const pole = new THREE.Vector3(side * 0.7, -1, -0.35);
      solve(limb, shoulder, hand, UPPER_ARM, FOREARM, pole, IDENTITY);
    }
  }
}

const IDENTITY = new THREE.Quaternion();

/**
 * Two-bone IK. Returns the lower bone's orientation in the solving space.
 * `parent` is the orientation of the upper bone's parent in that space.
 */
function solve(
  limb: Limb,
  origin: THREE.Vector3,
  target: THREE.Vector3,
  a: number,
  b: number,
  pole: THREE.Vector3,
  parent: THREE.Quaternion,
) {
  const { joint, end } = reach(origin, target, a, b, pole);
  const upper = aim(joint.clone().sub(origin), pole);
  const lower = aim(end.sub(joint), pole);
  limb.upper.quaternion.copy(parent).invert().multiply(upper);
  limb.lower.quaternion.copy(upper).invert().multiply(lower);
  return lower;
}

/** Where the middle joint and the tip go. Out-of-reach targets are clamped. */
export function reach(
  origin: THREE.Vector3,
  target: THREE.Vector3,
  a: number,
  b: number,
  pole: THREE.Vector3,
) {
  const direction = target.clone().sub(origin);
  const wanted = direction.length();
  const distance = THREE.MathUtils.clamp(
    wanted,
    Math.abs(a - b) + 0.001,
    a + b - 0.001,
  );
  if (wanted > 0.0001) direction.divideScalar(wanted);
  else direction.copy(DOWN);
  const along = (a * a - b * b + distance * distance) / (2 * distance);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = pole.clone().addScaledVector(direction, -pole.dot(direction));
  if (side.lengthSq() < 0.0001)
    side.set(1, 0, 0).addScaledVector(direction, -direction.x);
  side.normalize();
  const joint = origin
    .clone()
    .addScaledVector(direction, along)
    .addScaledVector(side, out);
  const end = origin.clone().addScaledVector(direction, distance);
  return { joint, end };
}

/** Orientation whose -y runs along the bone and whose +z leans to the pole. */
function aim(bone: THREE.Vector3, pole: THREE.Vector3) {
  const y = bone.clone().normalize().negate();
  const z = pole.clone().addScaledVector(y, -pole.dot(y));
  // Arms have their pole behind them; flip so the front of the limb stays front.
  if (z.lengthSq() < 0.0001) z.set(0, 0, 1).addScaledVector(y, -y.z);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, z),
  );
}
