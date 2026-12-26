import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import { std, type Materials } from "../materials";
import type { Model } from "../types";

export function buildSmg(materials: Materials): Model {
  const { gunmetal, blued, steel, polymer, rubber } = materials;
  const group = new THREE.Group();
  const action = new THREE.Group();
  const support = new THREE.Group();
  const mag = new THREE.Group();
  const {
    box,
    profile,
    tube,
    pin,
    rail,
    guard,
    triggerHand,
    supportHand,
    reticle,
    barrelRound,
    ring,
    hose,
  } = createKit(materials, group, support);

  // A rounded, eight-sided receiver with end caps
  barrelRound(0.033, 0.31, 0.022, -0.01, gunmetal, 8);
  barrelRound(0.036, 0.02, 0.022, -0.168, blued, 8);
  barrelRound(0.036, 0.024, 0.022, 0.148, blued, 8);
  profile(
    [
      [-0.17, -0.01],
      [0.15, -0.01],
      [0.14, -0.045],
      [0.02, -0.045],
      [-0.01, -0.035],
      [-0.11, -0.035],
      [-0.17, -0.025],
    ],
    0.05,
    polymer,
  );
  rail(0.056, -0.14, 0.12);
  box(0.004, 0.02, 0.066, 0.0305, 0.024, -0.02, rubber);
  box(0.006, 0.012, 0.046, 0.031, 0.024, -0.008, steel, action);
  // Cocking handle in its slot on the left
  box(0.003, 0.008, 0.11, -0.031, 0.034, -0.09, rubber);
  tube(0.007, -0.1, -0.075, 0.036, steel, action, -0.044);
  box(0.018, 0.008, 0.008, -0.034, 0.036, -0.088, steel, action);
  pin(-0.022, -0.13, 0.056);
  pin(-0.022, 0.11, 0.056);
  pin(-0.026, 0.045, 0.062, 0.008, steel);
  // Barrel shroud with rows of cooling holes, then a threaded muzzle
  tube(0.024, -0.175, -0.3, 0.012, blued);
  for (const z of [-0.198, -0.224, -0.25, -0.276]) {
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3 + (z < -0.23 ? Math.PI / 6 : 0);
      box(
        0.012,
        0.003,
        0.012,
        Math.cos(angle + Math.PI / 2) * 0.0238,
        0.012 + Math.sin(angle + Math.PI / 2) * 0.0238,
        z,
        rubber,
      ).rotation.z = angle;
    }
  }
  ring(0.012, -0.3, 0.02, 0.0045, gunmetal);
  tube(0.011, -0.3, -0.345, 0.012, steel);
  tube(0.016, -0.33, -0.378, 0.012, blued);
  for (const z of [-0.34, -0.35, -0.36])
    ring(0.012, z, 0.0158, 0.0018, gunmetal);
  ring(0.012, -0.379, 0.009, 0.003, steel);

  // Curved magazine
  profile(
    [
      [-0.105, -0.03],
      [-0.055, -0.03],
      [-0.054, -0.1],
      [-0.044, -0.18],
      [-0.027, -0.255],
      [-0.075, -0.268],
      [-0.092, -0.19],
      [-0.102, -0.11],
    ],
    0.03,
    gunmetal,
    mag,
  );
  profile(
    [
      [-0.024, -0.252],
      [-0.077, -0.266],
      [-0.08, -0.282],
      [-0.022, -0.268],
    ],
    0.038,
    polymer,
    mag,
  );
  for (const side of [-0.016, 0.016]) {
    hose(
      [
        [side, -0.045, -0.08],
        [side, -0.11, -0.078],
        [side, -0.18, -0.068],
        [side, -0.25, -0.052],
      ],
      0.0025,
      blued,
      mag,
    );
  }
  // Magazine well and a ribbed vertical foregrip
  box(0.04, 0.026, 0.064, 0, -0.045, -0.08, polymer);
  for (let y = -0.045; y >= -0.105; y -= 0.015)
    box(0.04, 0.005, 0.042, 0, y, -0.146, rubber);
  profile(
    [
      [-0.165, -0.025],
      [-0.125, -0.025],
      [-0.13, -0.115],
      [-0.16, -0.115],
    ],
    0.036,
    polymer,
  );

  guard(-0.005, 0.075, -0.042);
  profile(
    [
      [0.065, -0.038],
      [0.125, -0.038],
      [0.155, -0.155],
      [0.1, -0.165],
      [0.085, -0.095],
    ],
    0.04,
    polymer,
  );
  // Folding wire stock: one bent rod each side of a padded butt plate
  box(0.05, 0.05, 0.02, 0, 0.012, 0.165, gunmetal);
  pin(0.012, 0.172, 0.062, 0.011, steel);
  for (const side of [-0.027, 0.027]) {
    hose(
      [
        [side, 0.03, 0.17],
        [side, 0.032, 0.25],
        [side, 0.028, 0.31],
      ],
      0.0065,
      steel,
    );
    hose(
      [
        [side, -0.004, 0.17],
        [side, -0.03, 0.24],
        [side, -0.055, 0.31],
      ],
      0.0065,
      steel,
    );
  }
  profile(
    [
      [0.3, 0.045],
      [0.322, 0.045],
      [0.33, 0.0],
      [0.322, -0.07],
      [0.3, -0.07],
    ],
    0.066,
    rubber,
  );

  // Tube red dot, ring centred at y = 0.118
  box(0.04, 0.014, 0.06, 0, 0.072, 0.012, blued);
  box(0.016, 0.02, 0.03, 0, 0.082, 0.012, blued);
  for (const z of [-0.022, 0.042]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.031, 0.006, 10, 28),
      blued,
    );
    ring.position.set(0, 0.118, z);
    group.add(ring);
  }
  const shell = new THREE.CylinderGeometry(0.032, 0.032, 0.064, 28, 1, true);
  const housing = new THREE.Mesh(shell, std(0x1a1d23, 0.35, 0.9));
  (housing.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  housing.rotation.x = Math.PI / 2;
  housing.position.set(0, 0.118, 0.01);
  group.add(housing);
  for (const side of [-0.038, 0.038])
    box(0.012, 0.018, 0.018, side, 0.118, 0.01, gunmetal);

  triggerHand(-0.093, 0.108);
  supportHand(-0.085, -0.147, 0.02);
  return buildModel({
    group,
    action,
    muzzle: -0.38,
    support,
    mag,
    reach: new THREE.Vector3(0, -0.12, 0.07),
    flash: 0.75,
    tongue: 0.7,
    readout: new THREE.Vector3(-0.054, 0.032, 0.09),
    sight: 0.118,
    hip: new THREE.Vector3(0.16, -0.19, -0.48),
    actionTravel: 0.04,
    actionTime: 0.055,
    kick: 0.7,
    reticle: reticle(0.118, 0.01),
  });
}
