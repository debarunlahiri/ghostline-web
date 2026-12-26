import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

export function buildPistol(materials: Materials): Model {
  const { gunmetal, blued, steel, polymer, rubber, glove, tritium } = materials;
  const group = new THREE.Group();
  const action = new THREE.Group();
  const support = new THREE.Group();
  const mag = new THREE.Group();
  const {
    box,
    profile,
    tube,
    pin,
    guard,
    forearm,
    limb,
    finger,
    reticle,
    onSupport,
    ring,
    hose,
  } = createKit(materials, group, support);

  // Polymer frame with accessory rail and stippled grip
  profile(
    [
      [-0.12, -0.012],
      [-0.12, 0.016],
      [0.105, 0.016],
      [0.115, -0.004],
      [0.09, -0.018],
      [-0.055, -0.026],
      [-0.11, -0.026],
    ],
    0.038,
    polymer,
  );
  for (const z of [-0.105, -0.09, -0.075])
    box(0.04, 0.006, 0.006, 0, -0.022, z, rubber);
  profile(
    [
      [0.025, -0.008],
      [0.085, -0.008],
      [0.122, -0.145],
      [0.112, -0.158],
      [0.062, -0.156],
      [0.048, -0.075],
    ],
    0.038,
    polymer,
  );
  for (let y = -0.05; y >= -0.13; y -= 0.016) {
    box(
      0.041,
      0.006,
      0.034,
      0,
      y,
      0.07 + (-y - 0.05) * 0.28,
      rubber,
    ).rotation.x = -0.26;
  }
  box(0.044, 0.012, 0.062, 0, -0.163, 0.09, blued, mag).rotation.x = -0.06;
  box(0.03, 0.14, 0.038, 0, -0.092, 0.07, gunmetal, mag).rotation.x = -0.26;
  // Weapon light under the rail, hammer and magazine release
  tube(0.016, -0.075, -0.132, -0.034, gunmetal);
  ring(-0.034, -0.132, 0.013, 0.0035, steel);
  tube(0.011, -0.133, -0.134, -0.034, tritium);
  box(0.02, 0.016, 0.046, 0, -0.022, -0.08, polymer);
  hose(
    [
      [0, 0.012, 0.108],
      [0, 0.03, 0.124],
      [0, 0.044, 0.128],
    ],
    0.006,
    steel,
  );
  pin(-0.03, 0.045, 0.046, 0.007, blued);
  guard(-0.035, 0.04, -0.014);
  pin(0.002, 0.02, 0.044);
  box(0.004, 0.007, 0.028, -0.021, 0.006, 0.03, steel);

  // Slide with serrations, ejection port, barrel and iron sights
  profile(
    [
      [-0.125, 0.018],
      [-0.125, 0.05],
      [-0.112, 0.062],
      [0.108, 0.062],
      [0.112, 0.05],
      [0.112, 0.018],
    ],
    0.044,
    gunmetal,
    action,
  );
  for (let z = 0.055; z <= 0.1; z += 0.011) {
    for (const side of [-0.0223, 0.0223])
      box(0.002, 0.032, 0.005, side, 0.04, z, rubber, action);
  }
  box(0.003, 0.016, 0.046, 0.0222, 0.05, -0.012, rubber, action);
  box(0.02, 0.003, 0.046, 0.01, 0.0625, -0.012, steel, action);
  // Ported compensator on the threaded muzzle
  tube(0.009, -0.125, -0.136, 0.042, steel, action);
  tube(0.017, -0.136, -0.17, 0.042, blued, action);
  for (const z of [-0.146, -0.158])
    box(0.022, 0.008, 0.006, 0, 0.058, z, rubber, action);
  tube(0.0055, -0.17, -0.1705, 0.042, rubber, action);
  box(0.006, 0.014, 0.01, 0, 0.069, -0.115, blued, action);
  box(0.004, 0.004, 0.002, 0, 0.072, -0.1095, tritium, action);
  for (const side of [-0.012, 0.012]) {
    box(0.011, 0.014, 0.012, side, 0.069, 0.096, blued, action);
    box(0.0035, 0.0035, 0.002, side, 0.071, 0.1025, tritium, action);
  }

  // Two-handed grip: firing hand on the right, support hand wrapping it
  limb([0.028, -0.045, 0.08], [0.028, -0.1, 0.098], 0.02, glove);
  for (let i = 0; i < 3; i++) {
    const y = -0.066 - i * 0.022;
    const z = 0.035 + i * 0.008;
    finger(
      [
        [0.03, y, z + 0.03],
        [0.022, y, z],
        [-0.016, y, z - 0.004],
        [-0.032, y, z + 0.022],
      ],
      0.0105,
    );
  }
  finger(
    [
      [0.03, -0.028, 0.06],
      [0.026, -0.022, 0.025],
      [0.007, -0.028, 0.004],
    ],
    0.0105,
  );
  forearm([0.032, -0.11, 0.12], [0.17, -0.3, 0.45]);
  onSupport(() => {
    limb([-0.026, -0.08, 0.075], [-0.024, -0.12, 0.088], 0.021, glove);
    for (let i = 0; i < 3; i++) {
      const y = -0.078 - i * 0.022;
      const z = 0.035 + i * 0.008;
      finger(
        [
          [-0.033, y, z + 0.028],
          [-0.02, y, z - 0.016],
          [0.018, y, z - 0.014],
          [0.033, y, z + 0.01],
        ],
        0.0095,
      );
    }
    finger(
      [
        [-0.022, -0.03, 0.085],
        [-0.028, -0.008, 0.045],
        [-0.028, -0.006, 0.005],
      ],
      0.012,
    );
    finger(
      [
        [-0.032, -0.055, 0.06],
        [-0.033, -0.035, 0.03],
        [-0.03, -0.03, -0.012],
      ],
      0.011,
    );
    forearm([-0.038, -0.12, 0.11], [-0.22, -0.31, 0.42]);
  });
  return buildModel({
    group,
    action,
    muzzle: -0.17,
    support,
    mag,
    reach: new THREE.Vector3(0.02, -0.09, 0.05),
    locksBack: true,
    flash: 0.8,
    tongue: 0.6,
    bore: 0.042,
    readout: new THREE.Vector3(-0.05, 0.022, 0.08),
    sight: 0.072,
    hip: new THREE.Vector3(0.13, -0.16, -0.45),
    adsZ: -0.4,
    actionTravel: 0.055,
    actionTime: 0.1,
    kick: 1.5,
    reticle: reticle(0.072, -0.115),
  });
}
