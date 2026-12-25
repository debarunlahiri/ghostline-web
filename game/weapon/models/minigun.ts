import * as THREE from "three";
import { createKit, buildModel } from "../kit";
import type { Materials } from "../materials";
import type { Model } from "../types";

export function buildMinigun(materials: Materials): Model {
  const {
    gunmetal,
    blued,
    steel,
    polymer,
    rubber,
    olive,
    brass,
    red,
  } = materials;
  const group = new THREE.Group();
  const action = new THREE.Group();
  const support = new THREE.Group();
  const mag = new THREE.Group();
  const rotor = new THREE.Group();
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

  // Six barrels round a spindle, held together by clamp discs
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const x = Math.cos(angle) * 0.034;
    const y = Math.sin(angle) * 0.034;
    tube(0.0105, -0.13, -0.66, y, blued, rotor, x);
    tube(0.013, -0.64, -0.68, y, gunmetal, rotor, x);
    tube(0.006, -0.68, -0.682, y, rubber, rotor, x);
  }
  tube(0.012, -0.13, -0.66, 0, steel, rotor);
  for (const z of [-0.19, -0.4, -0.6])
    tube(0.05, z, z - 0.018, 0, gunmetal, rotor);

  // Drive housing and receiver
  tube(0.062, 0.02, -0.14, 0, gunmetal);
  tube(0.067, -0.11, -0.135, 0, blued);
  profile(
    [
      [0.015, -0.062],
      [0.015, 0.062],
      [0.17, 0.062],
      [0.19, 0.035],
      [0.19, -0.05],
      [0.16, -0.062],
    ],
    0.105,
    blued,
  );
  for (const z of [0.05, 0.08, 0.11]) box(0.11, 0.05, 0.008, 0, 0, z, rubber);
  pin(0.035, 0.155, 0.116, 0.009);
  pin(-0.035, 0.155, 0.116, 0.009);
  // Electric motor on top
  tube(0.03, -0.01, 0.12, 0.08, polymer);
  tube(0.033, 0.015, 0.035, 0.08, steel);
  box(0.008, 0.008, 0.002, 0, 0.08, 0.121, red);

  // Carry handle over the barrels
  for (const z of [-0.12, 0.02])
    box(0.016, 0.07, 0.016, 0, 0.11, z, gunmetal);
  tube(0.012, -0.135, 0.035, 0.148, rubber);

  // Ammunition drum and the belt feeding up into the receiver
  box(0.11, 0.13, 0.13, -0.11, -0.085, 0.085, olive, mag);
  box(0.114, 0.018, 0.134, -0.11, -0.015, 0.085, blued, mag);
  for (let i = 0; i < 6; i++) {
    const x = -0.098 + i * 0.011;
    const y = 0.004 + Math.sin((i / 5) * Math.PI) * 0.022;
    tube(0.006, 0.05, 0.1, y, brass, mag, x);
  }
  box(0.012, 0.014, 0.02, 0.058, 0.01, 0.06, steel, action);

  guard(0.05, 0.13, -0.06);
  profile(
    [
      [0.12, -0.056],
      [0.18, -0.056],
      [0.21, -0.17],
      [0.155, -0.18],
      [0.14, -0.11],
    ],
    0.042,
    polymer,
  );

  triggerHand(-0.11, 0.165);
  supportHand(-0.064, -0.075, 0.05);
  return buildModel({
    group,
    action,
    rotor,
    muzzle: -0.71,
    support,
    mag,
    reach: new THREE.Vector3(-0.06, -0.08, 0.16),
    flash: 1.15,
    tongue: 1.2,
    bore: 0,
    readout: new THREE.Vector3(-0.095, 0.06, 0.17),
    sight: 0.19,
    hip: new THREE.Vector3(0.19, -0.22, -0.56),
    adsZ: -0.5,
    actionTravel: 0.02,
    actionTime: 0.04,
    kick: 0.55,
    reticle: reticle(0.19, -0.12),
  });
}
