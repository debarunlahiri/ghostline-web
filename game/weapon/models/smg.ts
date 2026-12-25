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
  } = createKit(materials, group, support);

  profile(
    [
      [-0.17, -0.012],
      [-0.17, 0.038],
      [-0.15, 0.056],
      [0.13, 0.056],
      [0.15, 0.03],
      [0.15, -0.012],
    ],
    0.054,
    gunmetal,
  );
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
  rail(0.059, -0.14, 0.12);
  box(0.004, 0.018, 0.06, 0.0275, 0.022, -0.02, rubber);
  box(0.014, 0.012, 0.018, 0.034, 0.038, 0.02, steel, action);
  for (let z = -0.14; z <= -0.08; z += 0.018) {
    for (const side of [-0.0272, 0.0272])
      box(0.002, 0.026, 0.008, side, 0.02, z, rubber);
  }
  pin(-0.022, -0.13, 0.056);
  pin(-0.022, 0.11, 0.056);
  // Perforated barrel shroud
  tube(0.024, -0.17, -0.29, 0.012, blued);
  for (const z of [-0.195, -0.225, -0.255])
    tube(0.0255, z, z - 0.01, 0.012, gunmetal);
  tube(0.011, -0.29, -0.345, 0.012, steel);
  tube(0.015, -0.33, -0.36, 0.012, blued);

  // Straight stick magazine
  profile(
    [
      [-0.105, -0.03],
      [-0.06, -0.03],
      [-0.048, -0.255],
      [-0.093, -0.258],
    ],
    0.03,
    gunmetal,
    mag,
  );
  box(0.036, 0.014, 0.056, 0, -0.262, -0.07, polymer, mag);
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
  // Wire stock
  for (const side of [-0.024, 0.024]) {
    tube(0.006, 0.14, 0.31, 0.03, steel, group, side);
    tube(0.006, 0.14, 0.31, -0.03, steel, group, side);
  }
  profile(
    [
      [0.3, 0.045],
      [0.325, 0.045],
      [0.325, -0.07],
      [0.3, -0.07],
    ],
    0.062,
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
