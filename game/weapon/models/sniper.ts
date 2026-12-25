import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

export function buildSniper(materials: Materials): Model {
  const { gunmetal, blued, steel, polymer, rubber, olive, lens } = materials;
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
    limb,
  } = createKit(materials, group, support);

  // One-piece chassis stock with a cheek rest
  profile(
    [
      [-0.4, -0.04],
      [-0.4, -0.004],
      [-0.36, 0.008],
      [0.12, 0.008],
      [0.19, -0.012],
      [0.24, 0.028],
      [0.38, 0.028],
      [0.41, 0.012],
      [0.415, -0.115],
      [0.37, -0.12],
      [0.25, -0.075],
      [0.19, -0.14],
      [0.14, -0.135],
      [0.13, -0.052],
      [-0.1, -0.052],
      [-0.2, -0.04],
    ],
    0.052,
    olive,
  );
  profile(
    [
      [0.22, 0.03],
      [0.36, 0.03],
      [0.35, 0.056],
      [0.235, 0.056],
    ],
    0.042,
    polymer,
  );
  box(0.056, 0.14, 0.022, 0, -0.048, 0.423, rubber);
  profile(
    [
      [-0.1, 0.005],
      [-0.1, 0.038],
      [0.12, 0.038],
      [0.12, 0.005],
    ],
    0.042,
    gunmetal,
  );
  // Long fluted barrel and muzzle brake
  tube(0.02, -0.1, -0.3, 0.022, blued, group, 0, 0.016);
  tube(0.016, -0.3, -0.82, 0.022, blued, group, 0, 0.012);
  for (const [x, y] of [
    [0.0135, 0.022],
    [-0.0135, 0.022],
    [0, 0.0355],
  ])
    box(0.004, 0.004, 0.34, x, y, -0.52, rubber);
  tube(0.021, -0.81, -0.89, 0.022, gunmetal);
  for (const z of [-0.825, -0.848, -0.871])
    box(0.046, 0.012, 0.009, 0, 0.022, z, rubber);
  // Folded bipod
  for (const side of [-0.02, 0.02]) {
    tube(0.006, -0.37, -0.56, -0.036, steel, group, side);
    tube(0.009, -0.55, -0.58, -0.036, rubber, group, side);
  }
  box(0.052, 0.018, 0.03, 0, -0.03, -0.375, blued);

  profile(
    [
      [-0.085, -0.05],
      [-0.015, -0.05],
      [-0.018, -0.12],
      [-0.082, -0.125],
    ],
    0.036,
    gunmetal,
    mag,
  );
  guard(0.015, 0.1, -0.05);
  pin(-0.025, -0.11, 0.056);
  pin(-0.025, 0.095, 0.056);

  // Scope with bells, turrets and rings
  rail(0.042, -0.08, 0.11);
  tube(0.022, -0.1, 0.12, 0.11, blued);
  tube(0.024, -0.1, -0.17, 0.11, blued, group, 0, 0.04);
  tube(0.04, -0.17, -0.215, 0.11, blued);
  tube(0.035, -0.216, -0.219, 0.11, lens);
  tube(0.023, 0.12, 0.15, 0.11, blued, group, 0, 0.032);
  tube(0.033, 0.15, 0.19, 0.11, polymer);
  tube(0.027, 0.191, 0.193, 0.11, lens);
  for (const z of [-0.055, 0.075]) {
    box(0.022, 0.05, 0.02, 0, 0.07, z, gunmetal);
    tube(0.027, z - 0.01, z + 0.01, 0.11, gunmetal);
  }
  limb([0, 0.13, 0.01], [0, 0.156, 0.01], 0.014, gunmetal, 0.014);
  pin(0.11, 0.01, 0.078, 0.014, gunmetal);

  // Bolt handle
  tube(0.012, 0.11, 0.16, 0.022, steel, action);
  box(0.06, 0.012, 0.014, 0.05, 0.018, 0.085, steel, action).rotation.z =
    -0.15;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.019, 16, 12),
    polymer,
  );
  knob.position.set(0.088, 0.01, 0.085);
  action.add(knob);

  triggerHand(-0.085, 0.145);
  supportHand(-0.046, -0.24, 0.027);
  return buildModel({
    group,
    action,
    muzzle: -0.9,
    support,
    mag,
    reach: new THREE.Vector3(0, -0.06, 0.19),
    flash: 1.8,
    tongue: 1.7,
    bore: 0.022,
    readout: new THREE.Vector3(-0.056, 0.02, 0.1),
    sight: 0.11,
    hip: new THREE.Vector3(0.17, -0.21, -0.5),
    actionTravel: 0.11,
    actionDelay: 0.35,
    actionTime: 0.6,
    kick: 3,
  });
}
