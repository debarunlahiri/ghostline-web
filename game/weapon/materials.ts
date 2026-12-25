import * as THREE from "three";
import { woodTexture, camoTexture } from "./textures";

export const std = (
  color: number,
  roughness: number,
  metalness: number,
  map?: THREE.Texture,
) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    map: map ?? null,
  });

/** One set of materials, shared by every gun so that parts can be merged. */
export function createMaterials() {
  const gunmetal = std(0x30343b, 0.38, 0.85);
  const blued = std(0x1a1d23, 0.3, 0.9);
  const steel = std(0x9aa0a8, 0.24, 1);
  const polymer = std(0x17181b, 0.72, 0.05);
  const rubber = std(0x0e0f11, 0.95, 0);
  const tan = std(0x8a7455, 0.62, 0.15);
  const olive = std(0x4a5138, 0.6, 0.2);
  const wood = std(0xffffff, 0.5, 0.05, woodTexture());
  const brass = std(0xc99a45, 0.3, 1);
  const lens = std(0x14304f, 0.06, 1);
  const glove = std(0x1d1f24, 0.88, 0);
  const pad = std(0x2c2f36, 0.6, 0.1);
  const sleeve = std(0xffffff, 0.95, 0, camoTexture());
  const tritium = new THREE.MeshBasicMaterial({
    color: 0x7dff9a,
    toneMapped: false,
  });
  const red = new THREE.MeshBasicMaterial({
    color: 0xff3b2f,
    toneMapped: false,
  });
  const hull = std(0xa3271f, 0.5, 0.1);

  return {
    gunmetal,
    blued,
    steel,
    polymer,
    rubber,
    tan,
    olive,
    wood,
    brass,
    lens,
    glove,
    pad,
    sleeve,
    tritium,
    red,
    hull,
  };
}

export type Materials = ReturnType<typeof createMaterials>;
