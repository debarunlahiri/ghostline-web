import * as THREE from "three";
import { mergeByMaterial } from "../merge";
import { THEMES, type Theme } from "../themes";
import type { Level } from "./types";
import { panelTexture, skyTexture } from "./textures";
import { prepareShadows, tiledBox } from "./geometry";

/** Half the side of the free roam district. */
const CITY = 44;

/**
 * An open district for free roam: stacked rooftops to climb, gaps to leap,
 * low walls to vault and long walls to run along.
 */
export function buildDistrict(): Level {
  const group = new THREE.Group();
  const solids: THREE.Box3[] = [];
  const panel = panelTexture();
  const mat = (color: number) =>
    new THREE.MeshLambertMaterial({ color, map: panel });
  const glow = (color: number) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false });

  const ground = mat(0x4a4650);
  const boundary = mat(0x2e3450);
  const low = mat(0x8a5a44);
  const mid = mat(0x6a5f72);
  const tall = mat(0x3f5570);
  const runner = mat(0xb3361f);
  const cover = mat(0x6d6258);
  const trimMat = mat(0x221c22);
  const orange = glow(0xff7a1f);
  const cyan = glow(0x39e6d8);

  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    solid = true,
  ) => {
    const mesh = new THREE.Mesh(tiledBox(w, h, d, 2.5), material);
    mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
    group.add(mesh);
    if (solid) {
      solids.push(
        new THREE.Box3(
          new THREE.Vector3(x, y, z),
          new THREE.Vector3(x + w, y + h, z + d),
        ),
      );
    }
  };

  /** A flat-roofed block with a lit edge, given by its centre. */
  const block = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    material: THREE.Material,
  ) => {
    box(cx - w / 2, 0, cz - d / 2, w, h, d, material);
    const light = h > 3 ? cyan : orange;
    for (const z of [cz - d / 2 - 0.03, cz + d / 2 - 0.01])
      box(cx - w / 2, h - 0.14, z, w, 0.08, 0.04, light, false);
    for (const x of [cx - w / 2 - 0.03, cx + w / 2 - 0.01])
      box(x, h - 0.14, cz - d / 2, 0.04, 0.08, d, light, false);
  };

  box(-CITY - 1, -1, -CITY - 1, CITY * 2 + 2, 1, CITY * 2 + 2, ground);
  box(-CITY - 1, 0, -CITY - 1, CITY * 2 + 2, 12, 1, boundary);
  box(-CITY - 1, 0, CITY, CITY * 2 + 2, 12, 1, boundary);
  box(-CITY - 1, 0, -CITY, 1, 12, CITY * 2, boundary);
  box(CITY, 0, -CITY, 1, 12, CITY * 2, boundary);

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
  for (let at = -CITY + 4; at < CITY - 2; at += 4) {
    box(-0.08, 0.005, at, 0.16, 0.01, 1.6, cyan, false);
    box(at, 0.005, -0.08, 1.6, 0.01, 0.16, cyan, false);
  }
  for (const sx of [-1, 1])
    box(sx * 12 - 0.1, 0.004, -CITY, 0.2, 0.01, CITY * 2, trimMat, false);

  const ambient = new THREE.HemisphereLight(0xbfd4ff, 0x5a4650, 1.6);
  group.add(ambient);
  const sun = new THREE.DirectionalLight(0xffd2a8, 2.3);
  sun.position.set(14, 22, 8);
  group.add(sun);

  const spawns: THREE.Vector3[] = [];
  for (const x of [-40, -33, -22, -13, 0, 13, 22, 33, 40]) {
    for (const z of [-40, -28, -19, -9, 9, 19, 28, 40])
      spawns.push(new THREE.Vector3(x, 0, z));
  }
  // Rooftop positions for marksmen and ambushes.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      spawns.push(
        new THREE.Vector3(sx * 29, 5.4, sz * 33),
        new THREE.Vector3(sx * 27.5, 3.2, sz * 14),
      );
    }
  }

  mergeByMaterial(group);

  const open = spawns.filter((spawn) => {
    const room = new THREE.Box3(
      new THREE.Vector3(spawn.x - 0.4, spawn.y + 0.05, spawn.z - 0.4),
      new THREE.Vector3(spawn.x + 0.4, spawn.y + 1.8, spawn.z + 0.4),
    );
    return !solids.some((solid) => solid.intersectsBox(room));
  });

  prepareShadows(group, sun, new THREE.Vector3(), 64);

  const skies = new Map<Theme, THREE.CanvasTexture>();
  const skyFor = (theme: Theme) => {
    let sky = skies.get(theme);
    if (!sky) skies.set(theme, (sky = skyTexture(theme.sky)));
    return sky;
  };

  const level: Level = {
    sun,
    group,
    solids,
    spawns: open,
    start: new THREE.Vector3(0, 0, 40),
    bounds: { minX: -CITY, minZ: -CITY, width: CITY * 2, depth: CITY * 2 },
    sky: skyFor(THEMES[0]),
    fog: new THREE.Fog(THEMES[0].fog, 35, 170),
    setTheme(theme) {
      level.sky = skyFor(theme);
      level.fog.color.setHex(theme.fog);
      level.fog.near = 35 * theme.clarity;
      level.fog.far = 170 * theme.clarity;
      ambient.color.setHex(theme.ambient);
      ambient.intensity = theme.fill;
      sun.color.setHex(theme.sun);
      sun.intensity = theme.sunStrength;
    },
    dispose() {
      for (const sky of skies.values()) sky.dispose();
    },
  };
  return level;
}
