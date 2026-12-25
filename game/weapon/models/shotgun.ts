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
    wood,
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

  // Barrel with vent rib, magazine tube and clamp
  tube(0.019, -0.11, -0.6, 0.024, gunmetal);
  box(0.012, 0.004, 0.47, 0, 0.047, -0.345, blued);
  for (let z = -0.55; z <= -0.14; z += 0.07)
    box(0.006, 0.006, 0.012, 0, 0.043, z, blued);
  tube(0.017, -0.11, -0.53, -0.022, blued);
  tube(0.02, -0.52, -0.55, -0.022, steel);
  profile(
    [
      [-0.5, -0.04],
      [-0.47, -0.04],
      [-0.47, 0.043],
      [-0.5, 0.043],
    ],
    0.046,
    blued,
  );
  tube(0.0055, -0.575, -0.59, 0.051, brass);

  // Wooden pump with grip grooves
  tube(0.034, -0.39, -0.23, -0.022, wood, action);
  for (let z = -0.37; z <= -0.25; z += 0.02)
    tube(0.0355, z, z + 0.006, -0.022, rubber, action);
  tube(0.035, -0.4, -0.39, -0.022, blued, action);
  for (const side of [-0.022, 0.022])
    box(0.004, 0.008, 0.14, side, -0.018, -0.17, steel, action);

  guard(0.02, 0.1, -0.04);
  // Wooden stock with a pistol-grip wrist
  profile(
    [
      [0.145, 0.022],
      [0.22, -0.004],
      [0.4, -0.01],
      [0.405, -0.13],
      [0.37, -0.135],
      [0.23, -0.085],
      [0.175, -0.14],
      [0.13, -0.132],
      [0.125, -0.042],
      [0.145, -0.038],
    ],
    0.046,
    wood,
  );
  box(0.05, 0.128, 0.022, 0, -0.07, 0.412, rubber);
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
