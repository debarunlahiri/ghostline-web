import * as THREE from "three";
import type { Level } from "./types";
import { HALF, openMap } from "./open";

/**
 * An open district for free roam: stacked rooftops to climb, gaps to leap,
 * low walls to vault and long walls to run along.
 */
export function buildDistrict(): Level {
  const { mat, box, block, lowEdge: orange, highEdge: cyan, finish } = openMap({
    ground: 0x4a4650,
    boundary: 0x2e3450,
    edges: { low: 0xff7a1f, high: 0x39e6d8 },
  });

  const low = mat(0x8a5a44);
  const mid = mat(0x6a5f72);
  const tall = mat(0x3f5570);
  const runner = mat(0xb3361f);
  const cover = mat(0x6d6258);
  const trimMat = mat(0x221c22);

  // Four quarters, each a staircase of roofs: 1.2 m, 3.2 m, then 5.4 m.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      block(sx * 13, sz * 11, 3, 3, 1.2, low);
      block(sx * 18, sz * 14, 7, 8, 3.2, mid);
      // A leap of two metres to the next roof.
      block(sx * 27.5, sz * 14, 8, 8, 3.2, mid);
      block(sx * 29, sz * 22, 6, 8, 5.4, tall);
      block(sx * 29, sz * 33, 6, 10, 5.4, tall);
      block(sx * 22, sz * 33, 4, 4, 3.2, mid);
      block(sx * 16, sz * 33, 4, 4, 1.2, low);
      block(sx * 38, sz * 6, 5, 5, 2.4, cover);
      block(sx * 38, sz * 27, 4, 4, 1.2, low);
      // Low walls to vault and crates for cover.
      block(sx * 9, sz * 22, 7, 0.6, 1.1, cover);
      block(sx * 20, sz * 3, 0.6, 6, 1.1, cover);
      block(sx * 9, sz * 34, 2.4, 2.4, 2.2, cover);
      block(sx * 33, sz * 2.5, 2, 2, 1.1, cover);
      block(sx * 6, sz * 6, 2, 2, 1.1, cover);
    }
  }

  // The central tower, climbed from two sides.
  block(0, 0, 7, 7, 4.6, tall);
  block(-4.6, 0, 2.2, 3, 2.3, mid);
  block(4.6, 0, 2.2, 3, 2.3, mid);

  // Long walls for wall running.
  for (const sz of [-1, 1]) {
    box(-7, 0, sz * 16 - 0.4, 14, 5, 0.8, runner);
    box(-7, 3, sz * 16 - 0.43, 14, 0.07, 0.86, orange, false);
  }
  for (const sx of [-1, 1]) {
    box(sx * 25 - 0.4, 0, -6, 0.8, 5, 12, runner);
    box(sx * 25 - 0.43, 3, -6, 0.86, 0.07, 12, orange, false);
  }

  // Painted lanes so speed is easy to judge.
  for (let at = -HALF + 4; at < HALF - 2; at += 4) {
    box(-0.08, 0.005, at, 0.16, 0.01, 1.6, cyan, false);
    box(at, 0.005, -0.08, 1.6, 0.01, 0.16, cyan, false);
  }
  for (const sx of [-1, 1])
    box(sx * 12 - 0.1, 0.004, -HALF, 0.2, 0.01, HALF * 2, trimMat, false);

  const rooftops: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      rooftops.push(
        new THREE.Vector3(sx * 29, 5.4, sz * 33),
        new THREE.Vector3(sx * 27.5, 3.2, sz * 14),
      );
    }
  }

  return finish(new THREE.Vector3(0, 0, 40), rooftops);
}
