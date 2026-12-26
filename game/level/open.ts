import * as THREE from "three";
import { mergeByMaterial } from "../merge";
import { THEMES, type Theme } from "../themes";
import type { Level } from "./types";
import { panelTexture, skyTexture } from "./textures";
import { prepareShadows, tiledBox } from "./geometry";

/** Half the side of a free roam map. */
export const HALF = 44;

/**
 * What the open free roam maps share: the ground and boundary walls, the pieces
 * they are built from, the lights, sky and spawn points.
 */
export function openMap(colours: {
  ground: number;
  boundary: number;
  /** How much of the boundary is drawn. It stops you at any height. */
  rim?: number;
  /** North of this z is open water: no ground or rim is drawn there. */
  shore?: number;
  groundMap?: THREE.Texture;
  /** Lets a map wear its own sky and light in place of a sector's. */
  look?: (theme: Theme) => Theme;
  /** The lit edges of blocks: up to 3 m high, and above. */
  edges: { low: number; high: number };
}) {
  const group = new THREE.Group();
  const solids: THREE.Box3[] = [];
  const panel = panelTexture();
  const mat = (color: number, map: THREE.Texture = panel) =>
    new THREE.MeshLambertMaterial({ color, map });
  const glow = (color: number) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const lowEdge = glow(colours.edges.low);
  const highEdge = glow(colours.edges.high);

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
    const light = h > 3 ? highEdge : lowEdge;
    for (const z of [cz - d / 2 - 0.03, cz + d / 2 - 0.01])
      box(cx - w / 2, h - 0.14, z, w, 0.08, 0.04, light, false);
    for (const x of [cx - w / 2 - 0.03, cx + w / 2 - 0.01])
      box(x, h - 0.14, cz - d / 2, 0.04, 0.08, d, light, false);
  };

  const wall = mat(colours.boundary);
  const ground = mat(colours.ground, colours.groundMap);
  const shore = colours.shore ?? -HALF - 1;
  box(-HALF - 1, -1, shore, HALF * 2 + 2, 1, HALF + 1 - shore, ground);
  const rim = colours.rim ?? 12;
  for (const [x, z, w, d] of [
    [-HALF - 1, -HALF - 1, HALF * 2 + 2, 1],
    [-HALF - 1, HALF, HALF * 2 + 2, 1],
    [-HALF - 1, -HALF, 1, HALF * 2],
    [HALF, -HALF, 1, HALF * 2],
  ]) {
    const from = Math.max(z, shore);
    if (z + d > from) box(x, 0, from, w, rim, z + d - from, wall, false);
    solids.push(
      new THREE.Box3(
        new THREE.Vector3(x, 0, z),
        new THREE.Vector3(x + w, 12, z + d),
      ),
    );
  }

  /** `rooftops` are spawn points above the ground, for marksmen and ambushes. */
  const finish = (start: THREE.Vector3, rooftops: THREE.Vector3[]): Level => {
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
    spawns.push(...rooftops);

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
    const look = colours.look ?? ((theme: Theme) => theme);
    const first = look(THEMES[0]);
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
      start,
      bounds: { minX: -HALF, minZ: -HALF, width: HALF * 2, depth: HALF * 2 },
      sky: skyFor(first),
      fog: new THREE.Fog(first.fog, 35, 170),
      setTheme(sector) {
        const theme = look(sector);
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
    // So a map with its own look wears it before any sector is set.
    level.setTheme(THEMES[0]);
    return level;
  };

  return { group, solids, mat, box, block, lowEdge, highEdge, finish };
}
