import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

type Vec = [number, number, number];

/** A smooth line through the points. */
const curve = (points: Vec[]) =>
  new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));

export function buildMinigun(materials: Materials): Model {
  const { gunmetal, blued, steel, polymer, rubber, brass, red, glove } =
    materials;
  const group = new THREE.Group();
  const action = new THREE.Group();
  const support = new THREE.Group();
  const mag = new THREE.Group();
  const rotor = new THREE.Group();
  const {
    box,
    tube,
    pin,
    triggerHand,
    forearm,
    limb,
    finger,
    reticle,
    onSupport,
  } = createKit(materials, group, support);

  const put = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Group,
    [x, y, z]: Vec,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  /** An open ring facing down the barrels. */
  const ring = (z: number, radius: number, thick: number, parent = group) =>
    put(new THREE.TorusGeometry(radius, thick, 8, 28), gunmetal, parent, [
      0,
      0,
      z,
    ]);

  // Six long, slim barrels, well apart so that the gaps between them show.
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const x = Math.cos(angle) * 0.047;
    const y = Math.sin(angle) * 0.047;
    tube(0.0125, -0.13, -0.85, y, blued, rotor, x);
    tube(0.0155, -0.81, -0.855, y, gunmetal, rotor, x);
    tube(0.008, -0.855, -0.857, y, rubber, rotor, x);
  }
  tube(0.014, -0.13, -0.8, 0, steel, rotor);
  // Two clamps part way, each a disc inside a raised ring, and one at the muzzle.
  for (const z of [-0.43, -0.76]) {
    tube(0.04, z, z - 0.022, 0, gunmetal, rotor);
    ring(z - 0.011, 0.065, 0.008, rotor);
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3 + Math.PI / 6;
      box(
        0.03,
        0.008,
        0.018,
        Math.cos(angle) * 0.05,
        Math.sin(angle) * 0.05,
        z - 0.011,
        gunmetal,
        rotor,
      ).rotation.z = angle;
    }
  }
  ring(-0.838, 0.062, 0.006, rotor);

  // Drive housing: a stepped drum with cooling ribs where the barrels seat.
  tube(0.082, -0.07, -0.14, 0, gunmetal);
  tube(0.07, -0.005, -0.07, 0, blued);
  for (const z of [-0.078, -0.102, -0.126]) ring(z, 0.084, 0.005);

  // An eight-sided receiver with vented side plates and a rail on top.
  put(
    new THREE.CylinderGeometry(0.078, 0.078, 0.2, 8),
    blued,
    group,
    [0, 0, 0.095],
  ).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    box(0.014, 0.07, 0.15, side * 0.074, -0.004, 0.09, gunmetal);
    for (const z of [0.045, 0.075, 0.105, 0.135])
      box(0.004, 0.042, 0.012, side * 0.082, -0.004, z, rubber);
  }
  box(0.04, 0.012, 0.16, 0, 0.078, 0.09, gunmetal);
  for (let z = 0.025; z < 0.17; z += 0.022)
    box(0.05, 0.01, 0.01, 0, 0.088, z, blued);
  pin(0.04, 0.17, 0.17, 0.01);
  pin(-0.04, 0.17, 0.17, 0.01);

  // Back plate, the electric motor slung to one side and its cable.
  tube(0.07, 0.195, 0.225, 0, gunmetal);
  tube(0.034, 0.02, 0.17, -0.078, polymer, group, 0.052);
  tube(0.037, 0.03, 0.05, -0.078, steel, group, 0.052);
  box(0.012, 0.012, 0.004, 0.036, 0.052, 0.227, red);
  put(
    new THREE.TubeGeometry(
      curve([
        [0.052, -0.078, 0.17],
        [0.06, -0.05, 0.24],
        [0.02, 0.02, 0.245],
      ]),
      16,
      0.008,
      8,
    ),
    rubber,
    group,
    [0, 0, 0],
  );

  // The arched handle over the top.
  put(
    new THREE.TubeGeometry(
      curve([
        [0, 0.06, -0.125],
        [0, 0.17, -0.12],
        [0, 0.205, -0.065],
        [0, 0.175, 0],
        [0, 0.07, 0.03],
      ]),
      32,
      0.016,
      10,
    ),
    rubber,
    group,
    [0, 0, 0],
  );

  // A round ammunition drum slung on the left, with a spoked face.
  const drum: Vec = [-0.15, -0.14, 0.07];
  const across = (radius: number, width: number) =>
    new THREE.CylinderGeometry(radius, radius, width, 28).rotateZ(Math.PI / 2);
  put(across(0.1, 0.1), blued, mag, drum);
  put(across(0.108, 0.014), gunmetal, mag, [drum[0] - 0.052, drum[1], drum[2]]);
  put(across(0.108, 0.014), gunmetal, mag, [drum[0] + 0.052, drum[1], drum[2]]);
  put(across(0.026, 0.02), steel, mag, [drum[0] - 0.066, drum[1], drum[2]]);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    put(new THREE.BoxGeometry(0.008, 0.075, 0.012), gunmetal, mag, [
      drum[0] - 0.062,
      drum[1] + Math.cos(angle) * 0.056,
      drum[2] + Math.sin(angle) * 0.056,
    ]).rotation.x = angle;
  }
  box(0.09, 0.03, 0.05, -0.1, -0.055, 0.07, gunmetal, mag);

  // The belt: rounds linked side by side, looping from the drum into the gun.
  const belt = curve([
    [-0.17, -0.245, 0.06],
    [-0.245, -0.19, 0.065],
    [-0.262, -0.08, 0.07],
    [-0.21, 0.0, 0.075],
    [-0.13, 0.018, 0.08],
    [-0.075, 0.0, 0.085],
  ]);
  const round = new THREE.CylinderGeometry(0.0085, 0.0085, 0.052, 8).rotateX(
    Math.PI / 2,
  );
  const tip = new THREE.ConeGeometry(0.0085, 0.022, 8).rotateX(-Math.PI / 2);
  const link = new THREE.BoxGeometry(0.021, 0.008, 0.02);
  for (let i = 0; i <= 26; i++) {
    const at = belt.getPointAt(i / 26);
    const along = belt.getTangentAt(i / 26);
    put(round, brass, mag, [at.x, at.y, at.z]);
    put(tip, steel, mag, [at.x, at.y, at.z - 0.037]);
    put(link, gunmetal, mag, [at.x, at.y, at.z]).rotation.z = Math.atan2(
      along.y,
      along.x,
    );
  }
  box(0.012, 0.014, 0.022, 0.088, 0.02, 0.06, steel, action);

  // Carried at the waist: the right hand holds the grip at the back, and the
  // left comes over the top to hold the handle.
  box(0.042, 0.12, 0.05, 0, -0.03, 0.255, polymer).rotation.x = 0.25;
  box(0.03, 0.03, 0.06, 0, 0.025, 0.235, gunmetal);
  triggerHand(-0.03, 0.255);
  onSupport(() => {
    // Palm over the handle, fingers curled round the far side of it.
    limb([-0.045, 0.228, -0.055], [0.01, 0.238, -0.065], 0.026, glove);
    for (let i = 0; i < 4; i++) {
      const z = -0.105 + i * 0.026;
      finger(
        [
          [0, 0.238, z],
          [0.03, 0.218, z],
          [0.022, 0.182, z],
          [0, 0.176, z],
        ],
        0.011,
      );
    }
    finger(
      [
        [-0.04, 0.218, -0.035],
        [-0.028, 0.186, -0.065],
        [-0.006, 0.178, -0.09],
      ],
      0.013,
    );
    forearm([-0.065, 0.228, -0.035], [-0.36, 0.09, 0.34]);
  });

  return buildModel({
    group,
    action,
    rotor,
    muzzle: -0.875,
    support,
    mag,
    reach: new THREE.Vector3(-0.13, -0.24, 0.1),
    flash: 1.9,
    tongue: 2.1,
    bore: 0,
    readout: new THREE.Vector3(-0.1, 0.105, 0.18),
    sight: 0.25,
    hip: new THREE.Vector3(0.21, -0.29, -0.6),
    adsZ: -0.56,
    actionTravel: 0.02,
    actionTime: 0.04,
    kick: 0.3,
    reticle: reticle(0.25, -0.12),
  });
}
