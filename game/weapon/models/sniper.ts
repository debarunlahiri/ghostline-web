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
    barrelRound,
    ring,
    hose,
  } = createKit(materials, group, support);

  // Chassis fore-end and grip
  profile(
    [
      [-0.4, -0.036],
      [-0.39, -0.01],
      [-0.36, 0.008],
      [0.13, 0.008],
      [0.19, -0.008],
      [0.19, -0.04],
      [0.165, -0.055],
      [0.19, -0.135],
      [0.175, -0.145],
      [0.138, -0.14],
      [0.122, -0.056],
      [-0.1, -0.052],
      [-0.2, -0.042],
      [-0.37, -0.044],
    ],
    0.05,
    olive,
  );
  for (let z = -0.34; z <= -0.16; z += 0.045) {
    for (const side of [-0.0255, 0.0255])
      box(0.003, 0.012, 0.028, side, -0.02, z, rubber);
  }
  // Skeleton stock: two spars, a butt plate and an adjustable cheek rest
  profile(
    [
      [0.18, -0.002],
      [0.4, 0.024],
      [0.4, -0.004],
      [0.19, -0.034],
    ],
    0.034,
    olive,
  );
  profile(
    [
      [0.19, -0.046],
      [0.385, -0.094],
      [0.392, -0.12],
      [0.36, -0.116],
      [0.185, -0.07],
    ],
    0.028,
    olive,
  );
  profile(
    [
      [0.37, 0.026],
      [0.41, 0.022],
      [0.415, -0.12],
      [0.375, -0.122],
    ],
    0.044,
    olive,
  );
  profile(
    [
      [0.225, 0.034],
      [0.25, 0.056],
      [0.34, 0.058],
      [0.362, 0.038],
    ],
    0.044,
    polymer,
  );
  for (const z of [0.255, 0.33]) tube(0.006, z, z + 0.012, 0.022, steel);
  box(0.054, 0.146, 0.022, 0, -0.048, 0.425, rubber);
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
  // Long fluted barrel and a ported muzzle brake
  tube(0.02, -0.1, -0.3, 0.022, blued, group, 0, 0.016);
  tube(0.015, -0.3, -0.81, 0.022, blued, group, 0, 0.012);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    hose(
      [
        [Math.cos(angle) * 0.0142, 0.022 + Math.sin(angle) * 0.0142, -0.34],
        [Math.cos(angle) * 0.0126, 0.022 + Math.sin(angle) * 0.0126, -0.76],
      ],
      0.0024,
      gunmetal,
    );
  }
  ring(0.022, -0.3, 0.017, 0.004, steel);
  barrelRound(0.025, 0.09, 0.022, -0.855, gunmetal, 8);
  for (const z of [-0.83, -0.855, -0.88])
    box(0.056, 0.014, 0.011, 0, 0.022, z, rubber);
  ring(0.022, -0.902, 0.011, 0.004, steel);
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

  // Scope: long sunshade, stepped bells, knurled turrets and ringed mounts
  rail(0.042, -0.08, 0.11);
  tube(0.022, -0.1, 0.12, 0.11, blued);
  tube(0.022, -0.1, -0.17, 0.11, blued, group, 0, 0.04);
  tube(0.04, -0.17, -0.225, 0.11, blued);
  tube(0.037, -0.225, -0.275, 0.11, gunmetal);
  tube(0.033, -0.2755, -0.277, 0.11, lens);
  for (const z of [-0.175, -0.225, -0.274])
    ring(0.11, z, 0.039, 0.0028, gunmetal);
  tube(0.023, 0.12, 0.15, 0.11, blued, group, 0, 0.032);
  tube(0.033, 0.15, 0.19, 0.11, polymer);
  for (const z of [0.158, 0.168, 0.178]) ring(0.11, z, 0.0332, 0.0022, rubber);
  tube(0.027, 0.191, 0.193, 0.11, lens);
  for (const z of [-0.055, 0.075]) {
    box(0.024, 0.05, 0.022, 0, 0.07, z, gunmetal);
    tube(0.027, z - 0.011, z + 0.011, 0.11, gunmetal);
    pin(0.082, z, 0.052, 0.005);
  }
  limb([0, 0.13, 0.01], [0, 0.158, 0.01], 0.015, gunmetal, 0.015);
  pin(0.11, 0.01, 0.084, 0.015, gunmetal);
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    box(
      0.002,
      0.012,
      0.002,
      Math.cos(angle) * 0.015,
      0.162,
      0.01 + Math.sin(angle) * 0.015,
      steel,
    );
  }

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
