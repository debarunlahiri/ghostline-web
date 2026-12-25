import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

export function buildRifle(materials: Materials): Model {
  const { gunmetal, blued, steel, polymer, rubber, tritium, red } = materials;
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
  } = createKit(materials, group, support);

  // Upper and lower receiver
  profile(
    [
      [-0.15, 0],
      [-0.15, 0.044],
      [0.15, 0.044],
      [0.17, 0.028],
      [0.17, 0],
    ],
    0.056,
    gunmetal,
  );
  profile(
    [
      [-0.15, 0.002],
      [0.17, 0.002],
      [0.17, -0.028],
      [0.12, -0.046],
      [0.0, -0.046],
      [-0.012, -0.075],
      [-0.095, -0.075],
      [-0.105, -0.04],
      [-0.15, -0.03],
    ],
    0.05,
    blued,
  );
  rail(0.047, -0.14, 0.14);
  // Ejection port, forward assist and controls
  box(0.004, 0.022, 0.075, 0.0285, 0.017, -0.035, rubber);
  box(0.006, 0.016, 0.05, 0.0295, 0.017, -0.02, steel, action);
  tube(0.009, 0.075, 0.105, 0.022, gunmetal, group, 0.031);
  pin(-0.012, -0.125, 0.056);
  pin(-0.012, 0.135, 0.056);
  box(0.006, 0.012, 0.03, -0.028, -0.012, 0.05, steel);
  box(0.012, 0.01, 0.03, 0, 0.04, 0.178, blued, action);

  // Free-float handguard with cooling slots
  profile(
    [
      [-0.46, -0.024],
      [-0.46, 0.022],
      [-0.44, 0.044],
      [-0.15, 0.044],
      [-0.15, -0.032],
      [-0.43, -0.032],
    ],
    0.058,
    gunmetal,
  );
  rail(0.047, -0.445, -0.152);
  for (const side of [-0.0292, 0.0292]) {
    for (let z = -0.41; z <= -0.19; z += 0.052) {
      box(0.002, 0.013, 0.034, side, 0.014, z, rubber);
      box(0.002, 0.009, 0.026, side, -0.015, z, rubber);
    }
  }
  // Barrel, gas block and slotted muzzle brake
  tube(0.012, -0.45, -0.6, 0.008, blued);
  tube(0.017, -0.47, -0.5, 0.01, gunmetal);
  tube(0.018, -0.595, -0.665, 0.008, blued);
  for (const z of [-0.612, -0.63, -0.648])
    box(0.04, 0.008, 0.006, 0, 0.008, z, rubber);

  // Grenade launcher slung under the barrel, with its sight leaf and trigger
  tube(0.027, -0.22, -0.47, -0.062, blued);
  tube(0.031, -0.46, -0.485, -0.062, gunmetal);
  tube(0.018, -0.484, -0.488, -0.062, rubber);
  box(0.034, 0.03, 0.09, 0, -0.04, -0.26, gunmetal);
  box(0.012, 0.035, 0.012, 0, -0.095, -0.24, steel);

  // Curved, ribbed magazine
  profile(
    [
      [-0.092, -0.07],
      [-0.014, -0.07],
      [-0.02, -0.14],
      [-0.036, -0.195],
      [-0.058, -0.235],
      [-0.128, -0.212],
      [-0.108, -0.17],
      [-0.096, -0.125],
    ],
    0.036,
    gunmetal,
    mag,
  );
  profile(
    [
      [-0.058, -0.235],
      [-0.128, -0.212],
      [-0.134, -0.228],
      [-0.062, -0.252],
    ],
    0.042,
    polymer,
    mag,
  );
  for (const y of [-0.11, -0.14, -0.17])
    box(0.038, 0.005, 0.05, 0, y, -0.062, blued, mag).rotation.x = 0.18;

  guard(0.005, 0.085, -0.044);
  profile(
    [
      [0.075, -0.04],
      [0.135, -0.04],
      [0.172, -0.155],
      [0.165, -0.168],
      [0.112, -0.166],
      [0.098, -0.1],
    ],
    0.04,
    polymer,
  );
  // Buffer tube and adjustable stock
  tube(0.018, 0.165, 0.3, 0.012, blued);
  profile(
    [
      [0.22, 0.036],
      [0.385, 0.03],
      [0.39, -0.095],
      [0.36, -0.1],
      [0.285, -0.045],
      [0.22, -0.02],
    ],
    0.046,
    polymer,
  );
  box(0.05, 0.135, 0.018, 0, -0.032, 0.395, rubber);
  box(0.048, 0.02, 0.06, 0, -0.008, 0.33, rubber);

  // Open holographic sight: window centred at y = 0.13
  profile(
    [
      [-0.025, 0.056],
      [0.105, 0.056],
      [0.105, 0.082],
      [0.07, 0.09],
      [-0.015, 0.09],
      [-0.025, 0.08],
    ],
    0.062,
    blued,
  );
  for (const x of [-0.037, 0.037]) {
    profile(
      [
        [-0.01, 0.084],
        [0.045, 0.084],
        [0.03, 0.163],
        [-0.004, 0.163],
      ],
      0.01,
      blued,
      group,
      x,
    );
  }
  box(0.086, 0.011, 0.038, 0, 0.167, 0.012, blued);
  pin(0.07, 0.01, 0.07, 0.009);
  pin(0.07, 0.07, 0.07, 0.009);
  box(0.008, 0.004, 0.002, -0.014, 0.078, 0.106, red);
  box(0.008, 0.004, 0.002, 0.014, 0.078, 0.106, tritium);

  triggerHand(-0.095, 0.118);
  supportHand(-0.068, -0.34, 0.029);
  return buildModel({
    group,
    action,
    muzzle: -0.68,
    sight: 0.13,
    support,
    mag,
    reach: new THREE.Vector3(0, -0.15, 0.2),
    flash: 1,
    bore: 0.008,
    readout: new THREE.Vector3(-0.056, 0.03, 0.1),
    actionTravel: 0.05,
    reticle: reticle(0.13, 0.015),
  });
}
