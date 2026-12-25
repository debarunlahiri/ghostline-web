import * as THREE from "three";
import { mergeByMaterial } from "../merge";
import { THEMES } from "../themes";
import { GATE_Z, METAL, PLAYER_START, type Level } from "./types";
import { panelTexture, signTexture } from "./textures";
import { prepareShadows, tiledBox } from "./geometry";

const ARENA_HEIGHT = 5;
const HALF_WIDTH = 24;
const BACK_Z = -46;

export function buildArena(): Level {
  const scene = new THREE.Group();
  const solids: THREE.Box3[] = [];
  const panel = panelTexture();

  // Lambert shading is far cheaper per pixel than the physically based material.
  const mat = (color: number) =>
    new THREE.MeshLambertMaterial({ color, map: panel });
  const glow = (color: number) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false });

  const wallRed = mat(0xb3261a);
  const wallDark = mat(0x4a2b28);
  const wallBlue = mat(0x33415f);
  const floorMat = mat(0x54302a);
  const floorBlue = mat(0x2b3448);
  const ceilMat = mat(0x30201f);
  const crateMat = mat(0x6d554f);
  const trimMat = mat(0x241716);
  const barrelMat = mat(0x7a4a3a);
  const orange = glow(0xff7a1f);
  const green = glow(0x5dff8a);
  const cyan = glow(0x39e6d8);

  /** Box given by its min corner and size. */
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
    scene.add(mesh);
    if (solid) {
      solids.push(
        new THREE.Box3(
          new THREE.Vector3(x, y, z),
          new THREE.Vector3(x + w, y + h, z + d),
        ),
      );
    }
    return mesh;
  };

  // Floors and ceilings
  const width = HALF_WIDTH * 2;
  const depth = GATE_Z - BACK_Z;
  box(-HALF_WIDTH - 0.5, -1, BACK_Z - 0.5, width + 1, 1, depth + 0.5, floorMat);
  box(-2.5, -1, 18, 5, 1, 12.5, floorBlue);
  box(
    -HALF_WIDTH - 0.5,
    ARENA_HEIGHT,
    BACK_Z - 0.5,
    width + 1,
    0.5,
    depth + 0.5,
    ceilMat,
  );
  box(-2.5, 3.6, 18.4, 5, 0.5, 12.1, wallBlue);

  // Arena shell
  box(
    -HALF_WIDTH - 0.5,
    0,
    BACK_Z - 0.5,
    0.5,
    ARENA_HEIGHT,
    depth + 0.5,
    wallRed,
  );
  box(HALF_WIDTH, 0, BACK_Z - 0.5, 0.5, ARENA_HEIGHT, depth + 0.5, wallRed);
  box(-HALF_WIDTH, 0, BACK_Z - 0.5, width, ARENA_HEIGHT, 0.5, wallRed);
  box(-HALF_WIDTH, 0, 18, HALF_WIDTH - 2, ARENA_HEIGHT, 0.4, wallRed);
  box(2, 0, 18, HALF_WIDTH - 2, ARENA_HEIGHT, 0.4, wallRed);
  box(-2, 3.6, 18, 4, ARENA_HEIGHT - 3.6, 0.4, wallRed);

  // Start corridor
  box(-2.5, 0, 18.4, 0.5, 3.6, 12.1, wallBlue);
  box(2, 0, 18.4, 0.5, 3.6, 12.1, wallBlue);
  box(-2, 0, 30, 4, 3.6, 0.5, wallBlue);
  for (const x of [-1.98, 1.92]) {
    box(x, 0.02, 18.4, 0.06, 0.06, 11.6, cyan, false);
  }

  // Gate ring between corridor and arena
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.85, 0.07, 8, 14, Math.PI * 1.5),
    green,
  );
  ring.position.set(0, 1.75, 18.45);
  ring.rotation.z = -Math.PI / 4;
  scene.add(ring);

  /** A wall across the arena with an archway in each [left edge, width] opening. */
  const divider = (wallZ: number, openings: [number, number][]) => {
    let edge = -HALF_WIDTH;
    for (const [left, span] of openings) {
      box(edge, 0, wallZ, left - edge, ARENA_HEIGHT, 1, wallRed);
      edge = left + span;
      box(left, 3.3, wallZ, span, ARENA_HEIGHT - 3.3, 1, wallRed);
      for (const z of [wallZ - 0.06, wallZ + 1]) {
        // Frame posts, header and chamfered corners
        box(left - 0.18, 0, z, 0.18, 2.7, 0.06, trimMat, false);
        box(left + span, 0, z, 0.18, 2.7, 0.06, trimMat, false);
        box(left + 0.55, 3.3, z, span - 1.1, 0.18, 0.06, trimMat, false);
        for (const [cx, angle] of [
          [left + 0.25, Math.PI / 4],
          [left + span - 0.25, -Math.PI / 4],
        ]) {
          const corner = box(
            cx - 0.45,
            2.91,
            z,
            0.9,
            0.18,
            0.06,
            trimMat,
            false,
          );
          corner.rotation.z = angle;
        }
        const stripZ = z < wallZ ? wallZ - 0.09 : wallZ + 1.07;
        box(left - 0.04, 0.05, stripZ, 0.04, 2.6, 0.02, orange, false);
        box(left + span, 0.05, stripZ, 0.04, 2.6, 0.02, orange, false);
        box(left + 0.55, 3.27, stripZ, span - 1.1, 0.04, 0.02, orange, false);
      }
    }
    box(edge, 0, wallZ, HALF_WIDTH - edge, ARENA_HEIGHT, 1, wallRed);
  };
  divider(-4.5, [
    [-17, 4],
    [-3, 6],
    [13, 5],
  ]);
  divider(-26, [
    [-12, 5],
    [7, 5],
  ]);

  // Wall light strips and lower wainscot
  const innerDepth = GATE_Z - BACK_Z;
  for (const x of [-HALF_WIDTH + 0.02, HALF_WIDTH - 0.08]) {
    box(x, 4.4, BACK_Z, 0.06, 0.09, innerDepth, orange, false);
  }
  box(-HALF_WIDTH, 4.4, BACK_Z + 0.02, width, 0.09, 0.06, orange, false);
  box(-HALF_WIDTH, 0, BACK_Z, 0.08, 1.5, innerDepth, wallDark, false);
  box(HALF_WIDTH - 0.08, 0, BACK_Z, 0.08, 1.5, innerDepth, wallDark, false);
  box(-HALF_WIDTH, 0, BACK_Z, width, 1.5, 0.08, wallDark, false);

  // Ceiling beams
  for (let z = BACK_Z + 4; z <= 14; z += 8) {
    box(-HALF_WIDTH, ARENA_HEIGHT - 0.2, z, width, 0.2, 0.4, trimMat, false);
  }

  // Low partitions that split the middle hall into lanes
  for (const x of [-10, 9.4]) {
    box(x, 0, -19, 0.6, 2.8, 7, wallDark);
    box(x - 0.02, 2.8, -19, 0.64, 0.05, 7, orange, false);
  }

  // Full-height pillars in the back hall
  for (const [x, z] of [
    [-8, -33],
    [8, -33],
  ]) {
    box(x - 0.7, 0, z - 0.7, 1.4, ARENA_HEIGHT, 1.4, wallDark);
  }

  // Cover: [centre x, centre z, width, height, depth]
  const crates: [number, number, number, number, number][] = [
    // Front hall
    [-9, 10, 3, 2.4, 3],
    [10, 9, 3, 3, 4],
    [8, 1, 5, 1.8, 2],
    [0, 6, 2.4, 1.1, 1.2],
    [-12, 1, 2, 2.2, 3],
    [-19, 9, 3, 2.6, 5],
    [19, 11, 4, 2, 3],
    [18, 1, 2.4, 1.6, 2.4],
    [-20, 0.5, 3, 1.2, 2],
    // Middle hall
    [-7, -11, 3, 1.8, 1.6],
    [6, -12, 2, 2.4, 2],
    [0, -16, 6, 2, 1.6],
    [-18, -14, 5, 2.4, 2],
    [18, -13, 2, 2.6, 5],
    [-4, -21.5, 2.4, 1.1, 1.2],
    [12, -20, 4, 1.8, 2],
    [-14, -21, 2, 2.2, 2],
    // Back hall
    [11, -31, 3, 1.6, 3],
    [-11, -37, 4, 2.4, 2],
    [0, -36, 8, 2.2, 1.8],
    [-18, -39, 3, 2, 3],
    [18, -37, 2, 2.6, 6],
    [7, -41, 2.4, 1.1, 1.2],
    [-5, -42, 2.4, 3, 2.4],
  ];
  for (const [cx, cz, w, h, d] of crates) {
    box(cx - w / 2, 0, cz - d / 2, w, h, d, crateMat);
    box(
      cx - w / 2 - 0.04,
      h * 0.62,
      cz - d / 2 - 0.04,
      w + 0.08,
      0.1,
      d + 0.08,
      trimMat,
      false,
    );
    box(
      cx - w / 2 - 0.04,
      0,
      cz - d / 2 - 0.04,
      w + 0.08,
      0.18,
      d + 0.08,
      trimMat,
      false,
    );
  }

  // Barrels: [x, base y, z]
  const barrels: [number, number, number][] = [
    [-5.4, 0, -1.2],
    [-4.45, 0, -1.4],
    [-4.9, 1.15, -1.3],
    [-12, 0, -17],
    [-11, 0, -17.3],
    [12.5, 0, -7],
    [21, 0, -23],
    [3, 0, -28],
    [-21, 0, -30],
    [-20, 0, -30.4],
  ];
  const barrelGeometry = new THREE.CylinderGeometry(0.45, 0.45, 1.15, 18);
  const rimGeometry = new THREE.TorusGeometry(0.455, 0.025, 6, 18);
  for (const [x, y, z] of barrels) {
    const barrel = new THREE.Mesh(barrelGeometry, barrelMat);
    barrel.position.set(x, y + 0.575, z);
    scene.add(barrel);
    for (const offset of [-0.3, 0.3]) {
      const rim = new THREE.Mesh(rimGeometry, trimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, y + 0.575 + offset, z);
      scene.add(rim);
    }
    const solid = new THREE.Box3(
      new THREE.Vector3(x - 0.45, y, z - 0.45),
      new THREE.Vector3(x + 0.45, y + 1.15, z + 0.45),
    );
    solids.push(solid);
    METAL.add(solid);
  }

  // Signs
  const sign = (
    title: string,
    subtitle: string,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.6),
      new THREE.MeshBasicMaterial({
        map: signTexture(title, subtitle),
        toneMapped: false,
      }),
    );
    mesh.position.set(x, y, z);
    scene.add(mesh);
  };
  sign("COUNTER-STRAFE", "Tap the opposite key to stop", -7, 2.6, BACK_Z + 0.1);
  sign("AIM HIGH", "Headshots hit hardest", 6.5, 2.6, BACK_Z + 0.1);

  // Floor guide dashes from the gate into the arena
  for (let z = 16.5; z > 7; z -= 1.2) {
    box(-0.06, 0.005, z, 0.12, 0.01, 0.5, green, false);
  }

  // Lighting
  const ambient = new THREE.HemisphereLight(0xffd9cc, 0x2a1414, 1.6);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xffe2d0, 0.9);
  sun.position.set(5, 10, 7);
  scene.add(sun);
  const lamp = (
    color: number,
    intensity: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const light = new THREE.PointLight(color, intensity, 32, 1.6);
    light.position.set(x, y, z);
    scene.add(light);
  };
  // Few lights on purpose: every one adds work to every lit pixel.
  lamp(0xff3b1f, 80, -13, 4, 6);
  lamp(0xff3b1f, 80, 13, 4, 6);
  lamp(0xff4a22, 110, 0, 4, -15);
  lamp(0xff5a2a, 110, 0, 4, -36);
  lamp(0x6c8cff, 14, 0, 3, 24);

  const spawns = (
    [
      // Front hall
      [-11.5, 5],
      [12, 4.5],
      [-5.5, 2],
      [4, -1.5],
      [12, 14],
      [-21, 5],
      [21, 5],
      [-15, 13],
      [20, -1],
      [-19, -2],
      // Middle hall
      [-10, -8],
      [-4, -9],
      [3, -8],
      [9, -8],
      [-7, -18],
      [4, -20],
      [13, -12],
      [-14, -12],
      [0, -13],
      [-21, -10],
      [21, -19],
      [-20, -22],
      [16, -22],
      [0, -23],
      // Back hall
      [-7, -29],
      [5, -30],
      [-16, -30],
      [16, -30],
      [0, -40],
      [-12, -42],
      [13, -43],
      [21, -44],
      [-21, -44],
      [-22, -35],
      [12, -36],
    ] as const
  ).map(([x, z]) => new THREE.Vector3(x, 0, z));

  mergeByMaterial(scene);
  // The ceiling casts nothing, or it would put the whole bay in shade.
  prepareShadows(scene, sun, new THREE.Vector3(0, 0, -14), 40, [ceilMat]);

  const level: Level = {
    sun,
    group: scene,
    solids,
    spawns,
    start: PLAYER_START.clone(),
    bounds: {
      minX: -HALF_WIDTH,
      minZ: BACK_Z,
      width: HALF_WIDTH * 2,
      depth: 64,
    },
    sky: new THREE.Color(0x120a0c),
    fog: new THREE.Fog(0x120a0c, 24, 105),
    setTheme(theme) {
      // The first theme keeps the bay's own colours.
      const own = theme === THEMES[0];
      const haze = level.fog.color.setHex(own ? 0x120a0c : theme.fog);
      if (!own) haze.multiplyScalar(0.3);
      (level.sky as THREE.Color).copy(haze);
      level.fog.near = 24 * theme.clarity;
      level.fog.far = 105 * theme.clarity;
      ambient.color.setHex(own ? 0xffd9cc : theme.ambient);
      ambient.intensity = own ? 1.6 : theme.fill;
    },
    dispose() {},
  };
  return level;
}
