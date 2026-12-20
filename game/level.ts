import * as THREE from "three";
import { mergeByMaterial } from "./merge";
import type { Bounds } from "./nav";

export interface Level {
  /** Everything visible, so levels can be swapped. */
  group: THREE.Group;
  /** Axis-aligned solids used for movement, bullets and line of sight. */
  solids: THREE.Box3[];
  spawns: THREE.Vector3[];
  start: THREE.Vector3;
  bounds: Bounds;
  sky: number;
}

export const PLAYER_START = new THREE.Vector3(0, 0, 28);
/** Crossing this z (toward -z) leaves the start corridor and starts the clock. */
export const GATE_Z = 18;

const ARENA_HEIGHT = 5;
const HALF_WIDTH = 24;
const BACK_Z = -46;

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Brushed panel with seams and bolts, tinted by the material colour. */
function panelTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#d8d8d8";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const shade = 190 + Math.floor(Math.random() * 55);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
      ctx.fillRect(
        Math.random() * 256,
        Math.random() * 256,
        1 + Math.random() * 5,
        1,
      );
    }
    ctx.strokeStyle = "#6f6f6f";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.strokeStyle = "#f4f4f4";
    ctx.lineWidth = 1;
    ctx.strokeRect(6, 6, 244, 244);
    ctx.fillStyle = "#777";
    for (const x of [16, 240]) {
      for (const y of [16, 240]) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function signTexture(title: string, subtitle: string): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = "#0b0f18";
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "#39e6d8";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px system-ui, sans-serif";
    ctx.fillText(title, 256, 112);
    ctx.fillStyle = "#39e6d8";
    ctx.font = "30px system-ui, sans-serif";
    ctx.fillText(subtitle, 256, 176);
  });
}

/** Scales box UVs by world size so the panel texture tiles instead of stretching. */
function tiledBox(
  w: number,
  h: number,
  d: number,
  tile: number,
): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.attributes.uv;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (four vertices each).
  const faces: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  faces.forEach(([u, v], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * u) / tile, (uv.getY(i) * v) / tile);
    }
  });
  return geometry;
}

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
    solids.push(
      new THREE.Box3(
        new THREE.Vector3(x - 0.42, y, z - 0.42),
        new THREE.Vector3(x + 0.42, y + 1.15, z + 0.42),
      ),
    );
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
  scene.add(new THREE.HemisphereLight(0xffd9cc, 0x2a1414, 1.6));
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

  return {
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
    sky: 0x120a0c,
  };
}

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

  group.add(new THREE.HemisphereLight(0xbfd4ff, 0x3a2630, 1.9));
  const sun = new THREE.DirectionalLight(0xffd2a8, 1.6);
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

  return {
    group,
    solids,
    spawns: open,
    start: new THREE.Vector3(0, 0, 40),
    bounds: { minX: -CITY, minZ: -CITY, width: CITY * 2, depth: CITY * 2 },
    sky: 0x2a2338,
  };
}
