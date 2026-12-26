import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

export function buildRifle(materials: Materials): Model {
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
  // Ejection port with its dust cover, forward assist and controls
  box(0.004, 0.024, 0.08, 0.0285, 0.017, -0.035, rubber);
  box(0.006, 0.016, 0.052, 0.0295, 0.017, -0.02, steel, action);
  box(0.006, 0.006, 0.082, 0.031, 0.002, -0.035, blued);
  tube(0.01, 0.075, 0.11, 0.022, gunmetal, group, 0.031);
  tube(0.007, 0.11, 0.118, 0.022, steel, group, 0.031);
  pin(-0.012, -0.125, 0.058);
  pin(-0.012, 0.135, 0.058);
  pin(-0.02, 0.04, 0.064, 0.008, blued);
  box(0.006, 0.014, 0.034, -0.028, -0.012, 0.05, steel);
  box(0.006, 0.03, 0.01, -0.029, -0.022, -0.012, blued);
  box(0.05, 0.008, 0.012, 0, 0.038, 0.178, blued, action);
  box(0.012, 0.01, 0.03, 0, 0.038, 0.166, blued, action);

  // Eight-sided handguard: slots down the flats, a full-length rail on top
  barrelRound(0.037, 0.31, 0.006, -0.305, gunmetal, 8);
  barrelRound(0.041, 0.018, 0.006, -0.155, blued, 8);
  barrelRound(0.039, 0.014, 0.006, -0.455, blued, 8);
  rail(0.047, -0.455, -0.152);
  for (let z = -0.42; z <= -0.18; z += 0.047) {
    for (const side of [-1, 1]) {
      box(0.004, 0.011, 0.031, side * 0.0335, 0.006, z, rubber);
      box(0.004, 0.008, 0.031, side * 0.0245, -0.0185, z, rubber).rotation.z =
        side * -(Math.PI / 4);
    }
  }
  // Angled foregrip under the handguard, for the left hand to close on
  profile(
    [
      [-0.4, -0.026],
      [-0.27, -0.026],
      [-0.285, -0.04],
      [-0.375, -0.05],
    ],
    0.03,
    polymer,
  );
  // Barrel, low gas block and tube, then a slotted flash hider
  tube(0.0115, -0.46, -0.6, 0.006, blued);
  tube(0.018, -0.485, -0.515, 0.006, gunmetal);
  tube(0.004, -0.45, -0.5, 0.028, steel);
  tube(0.015, -0.59, -0.604, 0.006, steel);
  tube(0.017, -0.604, -0.68, 0.006, blued);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    box(
      0.005,
      0.005,
      0.042,
      Math.cos(angle) * 0.0165,
      0.006 + Math.sin(angle) * 0.0165,
      -0.645,
      rubber,
    ).rotation.z = angle;
  }
  ring(0.006, -0.681, 0.0105, 0.004, gunmetal);
  // Folded front sight
  box(0.026, 0.012, 0.03, 0, 0.06, -0.43, blued);
  box(0.006, 0.008, 0.038, 0, 0.068, -0.418, gunmetal);

  // Curved, ribbed magazine with a floor plate
  profile(
    [
      [-0.092, -0.07],
      [-0.012, -0.07],
      [-0.016, -0.115],
      [-0.026, -0.165],
      [-0.043, -0.207],
      [-0.067, -0.245],
      [-0.136, -0.214],
      [-0.115, -0.178],
      [-0.1, -0.135],
      [-0.094, -0.1],
    ],
    0.036,
    gunmetal,
    mag,
  );
  profile(
    [
      [-0.065, -0.242],
      [-0.138, -0.21],
      [-0.147, -0.228],
      [-0.074, -0.263],
    ],
    0.044,
    polymer,
    mag,
  );
  for (const side of [-0.019, 0.019]) {
    for (const [dz, lean] of [
      [-0.018, 0],
      [0.014, 0],
    ]) {
      hose(
        [
          [side, -0.08, -0.052 + dz + lean],
          [side, -0.135, -0.062 + dz],
          [side, -0.185, -0.08 + dz],
          [side, -0.222, -0.1 + dz],
        ],
        0.0025,
        blued,
        mag,
      );
    }
  }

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
  // Buffer tube with its notches and a skeleton stock
  tube(0.022, 0.165, 0.182, 0.012, gunmetal);
  tube(0.017, 0.18, 0.37, 0.012, blued);
  for (let z = 0.2; z <= 0.3; z += 0.025)
    box(0.008, 0.004, 0.01, 0, -0.006, z, rubber);
  profile(
    [
      [0.235, 0.036],
      [0.39, 0.032],
      [0.39, -0.004],
      [0.235, -0.008],
    ],
    0.048,
    polymer,
  );
  profile(
    [
      [0.24, -0.006],
      [0.275, -0.006],
      [0.385, -0.082],
      [0.385, -0.11],
      [0.36, -0.108],
    ],
    0.026,
    polymer,
  );
  profile(
    [
      [0.362, -0.002],
      [0.39, -0.002],
      [0.39, -0.11],
      [0.362, -0.106],
    ],
    0.046,
    polymer,
  );
  box(0.05, 0.148, 0.018, 0, -0.037, 0.397, rubber);
  for (let y = -0.09; y <= 0.02; y += 0.022)
    box(0.052, 0.005, 0.02, 0, y, 0.398, polymer);

  // Red dot sight: a short, thin-walled tube on a slim riser, so that almost
  // nothing but the rim stands between the eye and the target
  // The mount is matt, so it does not glare just under the dot.
  box(0.03, 0.012, 0.075, 0, 0.058, 0.012, polymer);
  box(0.016, 0.034, 0.038, 0, 0.078, 0.012, polymer);
  for (const z of [-0.012, -0.004, 0.004, 0.012, 0.02, 0.028, 0.036])
    ring(0.13, z, 0.035, 0.0033, blued);
  for (const z of [-0.014, 0.038]) ring(0.13, z, 0.035, 0.0042, gunmetal);
  // A brightness knob on the outside of the rim; nothing crosses the window
  box(0.012, 0.018, 0.02, 0.044, 0.13, 0.012, gunmetal);
  pin(0.064, -0.012, 0.044, 0.006);
  pin(0.064, 0.036, 0.044, 0.006);

  triggerHand(-0.095, 0.118);
  supportHand(-0.048, -0.34, 0.034);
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
    reticle: reticle(0.13, 0.015, 0xff1f14),
  });
}
