import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeByMaterial } from "../merge";
import type { Materials } from "./materials";
import type { Model, Point } from "./types";

/** Drawing helpers bound to one group; `parent` targets the moving part. */
export function createKit(
  materials: Materials,
  group: THREE.Group,
  support = group,
) {
  const { blued, steel, glove, pad, sleeve } = materials;

  /** Where limbs are drawn: the gun, or the hand that lets go of it. */
  let body = group;
  const add = (mesh: THREE.Mesh, parent: THREE.Group) => {
    parent.add(mesh);
    return mesh;
  };
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent = group,
  ) => {
    const radius = Math.min(w, h, d) * 0.32;
    const mesh = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 3, radius),
      material,
    );
    mesh.position.set(x, y, z);
    return add(mesh, parent);
  };
  /** A solid cut from a side-view outline, with bevelled edges. */
  const profile = (
    points: Point[],
    width: number,
    material: THREE.Material,
    parent = group,
    x = 0,
  ) => {
    const bevel = Math.min(0.009, width * 0.18);
    const shape = new THREE.Shape(
      points.map(([z, y]) => new THREE.Vector2(-z, y)),
    );
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 4,
      curveSegments: 16,
    });
    geometry.translate(0, 0, -(width / 2 - bevel));
    geometry.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.x = x;
    return add(mesh, parent);
  };
  /** A cylinder lying along the barrel axis, from z0 to z1. */
  const tube = (
    radius: number,
    z0: number,
    z1: number,
    y: number,
    material: THREE.Material,
    parent = group,
    x = 0,
    endRadius = radius,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(endRadius, radius, Math.abs(z1 - z0), 32),
      material,
    );
    mesh.rotation.x = z1 < z0 ? -Math.PI / 2 : Math.PI / 2;
    mesh.position.set(x, y, (z0 + z1) / 2);
    return add(mesh, parent);
  };
  /** A round part, or a flat-sided one, centred at z on the barrel axis. */
  const barrelRound = (
    radius: number,
    length: number,
    y: number,
    z: number,
    material: THREE.Material,
    sides = 20,
    parent = group,
  ) => {
    const geometry = new THREE.CylinderGeometry(
      radius,
      radius,
      length,
      sides,
      1,
      false,
      Math.PI / sides,
    );
    geometry.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, y, z);
    return add(mesh, parent);
  };
  /** A ring round the barrel axis; `arc` less than a full turn leaves a hoop. */
  const ring = (
    y: number,
    z: number,
    radius: number,
    thick: number,
    material: THREE.Material,
    parent = group,
    arc = Math.PI * 2,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(radius, thick, 12, 48, arc),
      material,
    );
    mesh.position.set(0, y, z);
    return add(mesh, parent);
  };
  /** A bent rod or cable through the points. */
  const hose = (
    points: [number, number, number][],
    radius: number,
    material: THREE.Material,
    parent = group,
  ) => {
    const path = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(...point)),
    );
    const geometry = new THREE.TubeGeometry(path, 40, radius, 12);
    return add(new THREE.Mesh(geometry, material), parent);
  };
  /** A cross pin or screw head showing on both sides. */
  const pin = (
    y: number,
    z: number,
    width: number,
    radius = 0.006,
    material: THREE.Material = steel,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 20),
      material,
    );
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(0, y, z);
    return add(mesh, group);
  };
  /** Picatinny rail: a base with evenly spaced teeth. */
  const rail = (y: number, z0: number, z1: number, parent = group) => {
    box(0.022, 0.006, z1 - z0, 0, y, (z0 + z1) / 2, blued, parent);
    for (let z = z0 + 0.006; z < z1 - 0.004; z += 0.018)
      box(0.032, 0.007, 0.01, 0, y + 0.006, z, blued, parent);
  };
  const guard = (z0: number, z1: number, y: number) => {
    profile(
      [
        [z0, y],
        [z1, y],
        [z1, y - 0.042],
        [z1 - 0.008, y - 0.05],
        [z0 + 0.012, y - 0.05],
        [z0, y - 0.038],
        [z0 + 0.008, y - 0.038],
        [z0 + 0.016, y - 0.043],
        [z1 - 0.012, y - 0.043],
        [z1 - 0.007, y - 0.036],
        [z1 - 0.007, y - 0.008],
        [z0, y - 0.008],
      ],
      0.014,
      blued,
    );
    // Trigger blade
    box(
      0.006,
      0.03,
      0.007,
      0,
      y - 0.018,
      (z0 + z1) / 2 + 0.008,
      steel,
    ).rotation.x = 0.35;
  };

  const limb = (
    from: [number, number, number],
    to: [number, number, number],
    radius: number,
    material: THREE.Material,
    endRadius = radius,
  ) => {
    const start = new THREE.Vector3(...from);
    const direction = new THREE.Vector3(...to).sub(start);
    const length = direction.length();
    const geometry =
      endRadius === radius
        ? new THREE.CapsuleGeometry(radius, length, 6, 16)
        : new THREE.CylinderGeometry(endRadius, radius, length, 20);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(start).addScaledVector(direction, 0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize(),
    );
    return add(mesh, body);
  };
  /** A finger or thumb bending through the given joints. */
  const finger = (joints: [number, number, number][], radius: number) => {
    for (let i = 1; i < joints.length; i++)
      limb(joints[i - 1], joints[i], radius * (1 - (i - 1) * 0.1), glove);
  };
  const forearm = (
    wrist: [number, number, number],
    elbow: [number, number, number],
  ) => {
    const along = (t: number) =>
      wrist.map((v, i) => v + (elbow[i] - v) * t) as [number, number, number];
    limb(wrist, along(0.22), 0.031, glove, 0.036);
    limb(along(0.18), along(0.25), 0.042, pad, 0.042);
    limb(along(0.24), elbow, 0.041, sleeve, 0.062);
  };
  /** Right hand wrapped around a pistol grip centred at (y, z). */
  const triggerHand = (y: number, z: number) => {
    limb(
      [0.031, y + 0.012, z + 0.008],
      [0.031, y - 0.03, z + 0.022],
      0.02,
      glove,
    );
    limb(
      [0.012, y - 0.02, z + 0.038],
      [0.028, y - 0.012, z + 0.034],
      0.022,
      glove,
    );
    for (let i = 0; i < 3; i++) {
      const level = y - 0.008 - i * 0.021;
      const depth = z - 0.038 + i * 0.008;
      finger(
        [
          [0.033, level, z - 0.008 + i * 0.008],
          [0.022, level, depth],
          [-0.018, level, depth - 0.002],
          [-0.03, level, depth + 0.02],
        ],
        0.0105,
      );
    }
    // Index finger reaching forward to the trigger, thumb over the far side
    finger(
      [
        [0.033, y + 0.022, z - 0.005],
        [0.028, y + 0.032, z - 0.042],
        [0.008, y + 0.028, z - 0.062],
      ],
      0.0105,
    );
    finger(
      [
        [0.02, y + 0.022, z + 0.035],
        [-0.026, y + 0.03, z + 0.012],
        [-0.03, y + 0.03, z - 0.028],
      ],
      0.012,
    );
    forearm([0.036, y - 0.03, z + 0.045], [0.18, y - 0.23, z + 0.36]);
  };
  /** Left hand cradling a fore-end whose underside is at height y. */
  const supportHand = (y: number, z: number, halfWidth: number) => {
    const out = halfWidth + 0.01;
    body = support;
    limb(
      [-out * 0.7, y - 0.014, z + 0.01],
      [out * 0.45, y - 0.016, z - 0.012],
      0.022,
      glove,
    );
    for (let i = 0; i < 4; i++) {
      const at = z - 0.038 + i * 0.022;
      finger(
        [
          [out * 0.4, y - 0.018, at],
          [out, y + 0.004, at - 0.002],
          [out, y + 0.038, at - 0.004],
        ],
        0.01,
      );
    }
    finger(
      [
        [-out * 0.75, y - 0.008, z + 0.024],
        [-out - 0.002, y + 0.022, z - 0.004],
        [-out, y + 0.038, z - 0.036],
      ],
      0.012,
    );
    forearm([-out - 0.012, y - 0.024, z + 0.035], [-0.3, y - 0.24, z + 0.45]);
    body = group;
  };
  const reticle = (y: number, z: number, dot?: number) => {
    const material = new THREE.MeshBasicMaterial({
      color: dot ?? 0x5dffb0,
      transparent: true,
      depthTest: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(
      dot
        ? new THREE.CircleGeometry(0.0019, 24)
        : new THREE.RingGeometry(0.0018, 0.0032, 20),
      material,
    );
    // A red dot is partly see-through, so it never hides what it marks.
    material.userData.strength = dot ? 0.6 : 1;
    mesh.position.set(0, y, z);
    mesh.renderOrder = 1;
    mesh.userData.keep = true;
    group.add(mesh);
    return material;
  };
  const onSupport = (draw: () => void) => {
    body = support;
    draw();
    body = group;
  };
  return {
    box,
    profile,
    tube,
    pin,
    barrelRound,
    ring,
    hose,
    rail,
    guard,
    triggerHand,
    supportHand,
    forearm,
    limb,
    finger,
    reticle,
    onSupport,
  };
}

export function buildModel(
  options: Partial<Model> &
    Pick<
      Model,
      | "group"
      | "muzzle"
      | "sight"
      | "action"
      | "readout"
      | "support"
      | "mag"
      | "reach"
    >,
): Model {
  mergeByMaterial(options.group);
  mergeByMaterial(options.action);
  options.group.add(options.action);
  for (const part of [options.support, options.mag]) {
    mergeByMaterial(part);
    options.group.add(part);
  }
  options.mag.visible = !options.shells;
  if (options.rotor) {
    mergeByMaterial(options.rotor);
    options.group.add(options.rotor);
  }
  return {
    hip: new THREE.Vector3(0.17, -0.2, -0.52),
    adsZ: -0.42,
    actionTravel: 0,
    actionDelay: 0,
    actionTime: 0.08,
    kick: 1,
    flash: 1,
    tongue: 1,
    bore: 0.012,
    reticle: null,
    ...options,
  };
}
