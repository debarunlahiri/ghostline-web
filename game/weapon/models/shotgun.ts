import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

export function buildShotgun(materials: Materials): Model {
  const {
    gunmetal,
    blued,
    steel,
    polymer,
    rubber,
    brass,
    hull,
  } = materials;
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
    triggerHand,
    supportHand,
    reticle,
    barrelRound,
    ring,
    hose,
  } = createKit(materials, group, support);

  profile(
    [
      [-0.11, -0.042],
      [-0.11, 0.036],
      [-0.09, 0.046],
      [0.11, 0.046],
      [0.15, 0.022],
      [0.15, -0.042],
    ],
    0.056,
    blued,
  );
  box(0.004, 0.026, 0.085, 0.029, 0.012, -0.01, rubber);
  box(0.005, 0.02, 0.07, 0.0295, 0.012, 0.002, steel);
  box(0.03, 0.004, 0.08, 0, -0.043, -0.03, rubber);
  pin(-0.012, 0.085, 0.06);
  pin(-0.012, -0.075, 0.06);

  // Barrel, magazine tube with its cap, and the clamp joining them
  tube(0.019, -0.11, -0.6, 0.024, gunmetal);
  tube(0.017, -0.11, -0.53, -0.022, blued);
  tube(0.021, -0.515, -0.555, -0.022, steel);
  for (const z of [-0.522, -0.532, -0.542])
    ring(-0.022, z, 0.021, 0.0018, gunmetal);
  for (const y of [0.024, -0.022]) ring(y, -0.49, 0.022, 0.006, blued);
  box(0.03, 0.02, 0.02, 0, 0, -0.49, blued);
  // Perforated heat shield over the barrel
  for (let z = -0.45; z <= -0.14; z += 0.044) {
    ring(0.024, z, 0.0225, 0.0028, blued, group, Math.PI);
  }
  for (const angle of [0.2, 0.9, Math.PI - 0.9, Math.PI - 0.2]) {
    tube(
      0.0035,
      -0.13,
      -0.46,
      0.024 + Math.sin(angle) * 0.0225,
      blued,
      group,
      Math.cos(angle) * 0.0225,
    );
  }
  // Toothed breaching muzzle and a brass bead
  barrelRound(0.024, 0.04, 0.024, -0.6, blued, 12);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    box(
      0.007,
      0.007,
      0.014,
      Math.cos(angle) * 0.021,
      0.024 + Math.sin(angle) * 0.021,
      -0.625,
      steel,
    );
  }
  tube(0.0055, -0.575, -0.59, 0.051, brass);

  // Ribbed pump grip with a flared lip at each end
  barrelRound(0.033, 0.16, -0.022, -0.31, polymer, 24, action);
  for (let z = -0.36; z <= -0.26; z += 0.02)
    ring(-0.022, z, 0.033, 0.004, rubber, action);
  for (const z of [-0.392, -0.232])
    ring(-0.022, z, 0.033, 0.0065, polymer, action);
  for (const side of [-0.022, 0.022])
    box(0.004, 0.008, 0.14, side, -0.018, -0.17, steel, action);

  guard(0.02, 0.1, -0.04);
  // Stock with a raised comb, pistol grip and sling loop
  profile(
    [
      [0.145, 0.026],
      [0.2, 0.0],
      [0.245, 0.014],
      [0.37, 0.012],
      [0.402, -0.006],
      [0.405, -0.128],
      [0.372, -0.134],
      [0.3, -0.096],
      [0.215, -0.056],
      [0.19, -0.05],
      [0.145, -0.038],
    ],
    0.044,
    polymer,
  );
  profile(
    [
      [0.108, -0.038],
      [0.175, -0.038],
      [0.19, -0.07],
      [0.182, -0.14],
      [0.165, -0.152],
      [0.128, -0.146],
      [0.135, -0.09],
    ],
    0.04,
    polymer,
  );
  for (let y = -0.075; y >= -0.125; y -= 0.012)
    box(0.043, 0.004, 0.03, 0, y, 0.158, rubber);
  box(0.05, 0.132, 0.022, 0, -0.064, 0.414, rubber);
  hose(
    [
      [-0.024, -0.08, 0.33],
      [-0.036, -0.1, 0.345],
      [-0.024, -0.105, 0.365],
    ],
    0.003,
    steel,
  );
  // Spare shells in a side saddle
  box(0.01, 0.045, 0.11, -0.032, 0.002, 0.02, polymer);
  for (let z = -0.02; z <= 0.06; z += 0.026) {
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.055, 14),
      hull,
    );
    shell.position.set(-0.045, 0.006, z);
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.012, 14),
      brass,
    );
    head.position.set(-0.045, -0.027, z);
    group.add(shell, head);
  }

  // The shell going in, shown only while loading
  tube(0.011, -0.055, 0.0, -0.058, hull, mag);
  tube(0.012, 0.0, 0.014, -0.058, brass, mag);

  triggerHand(-0.075, 0.135);
  supportHand(-0.058, -0.31, 0.034);
  return buildModel({
    group,
    action,
    muzzle: -0.62,
    support,
    mag,
    reach: new THREE.Vector3(0, -0.005, 0.27),
    shells: true,
    flash: 1.7,
    tongue: 1.3,
    bore: 0.024,
    readout: new THREE.Vector3(-0.058, 0.01, 0.09),
    sight: 0.056,
    adsZ: -0.4,
    actionTravel: 0.1,
    actionDelay: 0.25,
    actionTime: 0.34,
    kick: 2.6,
    reticle: reticle(0.056, -0.2),
  });
}
