import * as THREE from "three";
import { THEMES, type Theme } from "../themes";
import type { Level } from "./types";
import { openMap } from "./open";
import { asphaltTexture, corrugatedTexture } from "./textures";

/** A container is 6 m long, 2.4 m wide and low enough to climb. */
const LONG = 6;
const WIDE = 2.4;
const TIER = 2.6;
/** The freighter's deck, one climb above the quay. */
const DECK = 2.6;

/** A clear harbour morning, worn in place of the first sector's dusk. */
const MORNING: Theme = {
  ...THEMES[0],
  sky: ["#1f5f9e", "#5b9ad0", "#bfd9e8", "#f6e3c4", "#4d7d90", "#1d4256"],
  fog: 0xb4cbd8,
  clarity: 1.2,
  ambient: 0xcfe4ff,
  fill: 1.7,
  sun: 0xffe2b0,
  sunStrength: 3,
};

/**
 * A harbour for free roam: a freighter moored along the north side, a walled
 * warehouse to the west, a rail siding across the middle and a container yard
 * to the east, with the sea all round.
 */
export function buildDockyard(): Level {
  const { group, solids, mat, box, lowEdge: amber, highEdge: red, finish } =
    openMap({
      ground: 0x8b9094,
      groundMap: asphaltTexture(),
      boundary: 0x6f6a62,
      // Low enough to look out over; it still cannot be crossed.
      rim: 0.9,
      shore: -29,
      edges: { low: 0xffc21f, high: 0xff4a3d },
      look: (theme) => (theme === THEMES[0] ? MORNING : theme),
    });

  const ribs = corrugatedTexture();
  const paint = [0xc8432f, 0x1f7d96, 0xe0a526, 0x4f8a45, 0xd8d5cc].map(
    (colour) => mat(colour, ribs),
  );
  const hull = mat(0x8c2f26);
  const deck = mat(0x6b7378);
  const white = mat(0xdfe3e2);
  const brick = mat(0x9a6a52, ribs);
  const concrete = mat(0x9b978d);
  const timber = mat(0xa9773f);
  const steel = mat(0x33383f);
  const orange = mat(0xe8731c);
  const barrel = mat(0xb23a2a);
  const glass = mat(0x1d3444);
  const tyre = mat(0x17181b);
  const sleeper = mat(0x54402f);

  /** Something solid that is drawn by other shapes. */
  const solid = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) =>
    solids.push(
      new THREE.Box3(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(x + w, y + h, z + d),
      ),
    );

  /** A crate or barrier by its centre, with a dark lid and no lamps. */
  const block = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    material: THREE.Material,
  ) => {
    box(cx - w / 2, 0, cz - d / 2, w, h, d, material);
    box(cx - w / 2 - 0.02, h - 0.1, cz - d / 2 - 0.02, w + 0.04, 0.09, d + 0.04, steel, false);
  };

  /** Extrudes a flat outline into a solid-looking shape. It does not collide. */
  const extrude = (
    outline: [number, number][],
    depth: number,
    material: THREE.Material,
  ) => {
    const geometry = new THREE.ExtrudeGeometry(
      new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v))),
      { depth, bevelEnabled: false },
    );
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) / 2.5, uv.getY(i) / 2.5);
    const mesh = new THREE.Mesh(geometry, material);
    group.add(mesh);
    return mesh;
  };

  /** A shape given by its plan as [x, z] corners, standing from y. */
  const prism = (
    plan: [number, number][],
    y: number,
    height: number,
    material: THREE.Material,
  ) => {
    const mesh = extrude(
      plan.map(([x, z]) => [x, -z]),
      height,
      material,
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
  };

  /** A wheel on an axle that runs along z. */
  const wheel = (x: number, y: number, z: number, radius: number) => {
    for (const [size, width, material] of [
      [radius, 0.3, tyre],
      [radius * 0.45, 0.34, white],
    ] as const) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(size, size, width, 16),
        material,
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, y, z);
      group.add(mesh);
    }
  };

  /**
   * Containers by the centre of the bottom one. `along` is the way the long
   * side runs, and `tiers` is how many are stacked from `base`.
   */
  let next = 0;
  const stack = (
    cx: number,
    cz: number,
    along: "x" | "z",
    tiers: number,
    base = 0,
  ) => {
    const w = along === "x" ? LONG : WIDE;
    const d = along === "x" ? WIDE : LONG;
    for (let tier = 0; tier < tiers; tier++) {
      const y = base + tier * TIER;
      box(cx - w / 2, y, cz - d / 2, w, TIER, d, paint[next++ % paint.length]);
      // A dark frame at each seam, so the stack reads as separate boxes.
      box(
        cx - w / 2 - 0.02,
        y + TIER - 0.1,
        cz - d / 2 - 0.02,
        w + 0.04,
        0.08,
        d + 0.04,
        steel,
        false,
      );
      // Corner posts.
      for (const px of [cx - w / 2 - 0.02, cx + w / 2 - 0.1]) {
        for (const pz of [cz - d / 2 - 0.02, cz + d / 2 - 0.1])
          box(px, y, pz, 0.12, TIER - 0.1, 0.12, steel, false);
      }
      // Locking bars on the doors at one end.
      for (const at of [-0.7, -0.25, 0.25, 0.7]) {
        if (along === "x")
          box(cx + w / 2, y + 0.15, cz + at - 0.03, 0.05, TIER - 0.4, 0.06, steel, false);
        else
          box(cx + at - 0.03, y + 0.15, cz + d / 2, 0.06, TIER - 0.4, 0.05, steel, false);
      }
    }
  };

  // The freighter: a long hull drawn to a point at the bow, to the west.
  solid(-30, 0, -43, 66, DECK, 14);
  // The water either side of it, and behind, cannot be walked into.
  solid(-45, 0, -45, 15, 12, 16);
  solid(36, 0, -45, 9, 12, 16);
  solid(-30, 0, -44.5, 66, 12, 1.5);
  // Bulwarks at both ends of the deck, and the quay's edge beside the ship.
  for (const x of [-30, 35.88]) box(x, DECK, -43, 0.12, 0.9, 14, hull, false);
  box(-44, 0, -29.4, 14, 0.9, 0.4, concrete, false);
  box(36, 0, -29.4, 8, 0.9, 0.4, concrete, false);
  const plan: [number, number][] = [
    [36, -43],
    [36, -29],
    [-29, -29],
    [-34, -30.5],
    [-40, -36],
    [-34, -41.5],
    [-29, -43],
  ];
  prism(plan, -1, 1.55, steel);
  prism(plan, 0.55, DECK - 0.55, hull);
  prism(plan, DECK, 0.02, deck);
  box(-29, 1.7, -29, 65, 0.3, 0.04, white, false);
  // Gangways up from the quay.
  for (const x of [-22, -2, 18]) block(x, -28, 3, 2, 1.3, steel);
  // Deck cargo.
  stack(-22, -37, "x", 1, DECK);
  stack(-12, -34, "z", 1, DECK);
  stack(-2, -39, "x", 1, DECK);
  stack(8, -35, "x", 1, DECK);
  stack(17, -38, "z", 1, DECK);
  // The bridge at the stern, two climbs up from the deck, and its funnel.
  box(24, DECK, -42, 10, 2.4, 9, white);
  box(26, 5, -41, 6, 2.2, 6, white);
  box(23.9, 4, -42.1, 10.2, 0.5, 9.2, steel, false);
  box(28, 7.2, -39, 2.4, 3.5, 2.4, orange);

  // The warehouse: brick walls with wide doors, open to the sky.
  const wall = (x: number, z: number, w: number, d: number) => {
    box(x, 0, z, w, 5, d, brick);
    box(x - 0.03, 3, z - 0.03, w + 0.06, 0.07, d + 0.06, amber, false);
  };
  wall(-40, -18, 8, 0.8);
  wall(-26, -18, 8, 0.8);
  wall(-40, 16, 8, 0.8);
  wall(-26, 16, 8, 0.8);
  for (const x of [-40, -18.8]) {
    wall(x, -17.2, 0.8, 11);
    wall(x, 5.2, 0.8, 10.8);
  }
  for (const x of [-35, -23]) {
    for (const z of [-11, -2, 9]) block(x, z, 1.4, 5, 2.2, timber);
  }
  block(-29, -7, 2.4, 2.4, 1.1, timber);
  block(-29, 7.5, 2.4, 2.4, 1.1, timber);
  block(-29, 12, 4, 1, 1.1, timber);

  // The rail line, running from one side of the harbour to the other.
  for (let x = -43.6; x < 43.6; x += 1.2)
    box(x, 0.005, 1.5, 0.35, 0.03, 3.1, sleeper, false);
  for (const z of [2.2, 3.9]) box(-44, 0.03, z - 0.06, 88, 0.09, 0.12, steel, false);

  /** A wagon on the line: its frame, wheels, couplers and what it carries. */
  const wagon = (x: number, length: number, load: "flat" | "van") => {
    const top = load === "flat" ? 1.2 : TIER;
    solid(x, 0, 1.8, length, top, 2.6);
    box(x, 0.75, 1.9, length, 0.25, 2.4, steel, false);
    for (const at of [0.9, 1.9, length - 1.9, length - 0.9]) {
      for (const z of [2.2, 3.9]) wheel(x + at, 0.5, z, 0.4);
    }
    for (const at of [x - 0.5, x + length]) box(at, 0.8, 2.95, 0.5, 0.15, 0.3, steel, false);
    if (load === "flat") {
      box(x, 1, 1.8, length, 0.2, 2.6, sleeper, false);
      return;
    }
    box(x, 1, 1.8, length, TIER - 1.1, 2.6, paint[next++ % paint.length], false);
    box(x - 0.05, TIER - 0.1, 1.75, length + 0.1, 0.1, 2.7, steel, false);
    for (const z of [1.77, 4.4])
      box(x + length / 2 - 1, 1.05, z, 2, TIER - 1.3, 0.03, steel, false);
  };
  wagon(-12.5, 7, "flat");
  wagon(-3, 6, "van");
  wagon(5, 6, "van");
  wagon(13.5, 7, "flat");
  wagon(27, 6, "van");

  // The locomotive at the head of the line, its cab facing east.
  solid(34.5, 0, 1.8, 5, 2.2, 2.6);
  solid(39.5, 0, 1.8, 2.5, TIER, 2.6);
  box(34.5, 0.75, 1.85, 7.8, 0.3, 2.5, steel, false);
  box(34.5, 1.05, 2.05, 5, 1.15, 2.1, orange, false);
  extrude(
    [
      [39.5, 1.05],
      [42, 1.05],
      [42, 1.75],
      [41.5, TIER],
      [39.5, TIER],
    ],
    2.6,
    orange,
  ).position.z = 1.8;
  for (const z of [1.77, 4.4]) box(39.9, 1.8, z, 1.2, 0.55, 0.03, glass, false);
  box(36, 2.2, 2.8, 0.5, 0.5, 0.5, steel, false);
  for (const at of [35.4, 36.5, 40, 41.2])
    for (const z of [2.2, 3.9]) wheel(at, 0.5, z, 0.45);

  /**
   * A lorry and its trailer. `rear` is the x of the tail, and `face` is 1 to
   * point east or -1 to point west.
   */
  const lorry = (rear: number, z: number, face: 1 | -1) => {
    const at = (along: number) => rear + face * along;
    const span = (from: number, length: number) =>
      face === 1 ? at(from) : at(from + length);
    solid(span(0, 7.5), 0, z - 1.25, 7.5, TIER, 2.5);
    solid(span(7.5, 2.5), 0, z - 1.25, 2.5, 2.9, 2.5);
    box(span(0, 9.8), 0.75, z - 0.9, 9.8, 0.35, 1.8, steel, false);
    // The load.
    box(span(0.1, 7), 1.1, z - 1.2, 7, TIER - 1.1, 2.4, paint[next++ % paint.length], false);
    /** A side view carried across the width of the cab. */
    const across = (
      outline: [number, number][],
      width: number,
      material: THREE.Material,
    ) => {
      extrude(
        outline.map(([along, y]) => [at(along), y]),
        width,
        material,
      ).position.z = z - width / 2;
    };
    across(
      [[7.6, 0.8], [10, 0.8], [10, 1.75], [9.4, 2.9], [7.6, 2.9]],
      2.4,
      white,
    );
    // Side windows, then the raked windscreen.
    across([[8.4, 1.85], [9.75, 1.85], [9.35, 2.65], [8.4, 2.65]], 2.44, glass);
    across([[9.98, 1.8], [10.06, 1.8], [9.5, 2.85], [9.42, 2.85]], 2.1, glass);
    box(span(9.9, 0.25), 0.7, z - 1.2, 0.25, 0.35, 2.4, steel, false);
    for (const side of [-0.85, 0.65])
      box(span(10, 0.08), 1.2, z + side, 0.08, 0.2, 0.2, amber, false);
    for (const along of [0.9, 2.1, 6.8, 9.1]) {
      for (const side of [-1.1, 1.1]) wheel(at(along), 0.55, z + side, 0.55);
    }
  };
  lorry(19, 40, 1);
  lorry(-19, 40, -1);
  lorry(21, -3.5, 1);

  // The container yard, in uneven rows.
  stack(10, -8, "z", 2);
  stack(12.4, -8, "z", 1);
  stack(20, -14, "x", 2);
  stack(20, -11.6, "x", 1);
  stack(33, -10, "z", 2);
  stack(33, -18, "z", 1);
  stack(27, -22, "x", 1);
  stack(6, -20, "x", 1);
  stack(16, 14, "x", 1);
  stack(16, 16.4, "x", 2);
  stack(26, 14, "z", 2);
  stack(36, 18, "x", 1);
  stack(38, 26, "z", 2);
  stack(22, 27, "x", 1);
  stack(29, 33, "x", 2);
  // The step up to it.
  stack(29, 30.6, "x", 1);
  stack(12, 32, "z", 1);

  // The open quay to the south and west: cargo and bollards.
  for (const [x, z] of [
    [-6, 14],
    [2, 24],
    [-14, 30],
    [-30, 27],
    [-2, -12],
    [-11, -5],
  ])
    block(x, z, 2.4, 2.4, 1.1, timber);
  block(-22, 24, 4, 4, 2.2, concrete);
  block(-33, 34, 8, 1, 1.1, concrete);
  block(-8, 22, 1, 7, 1.1, concrete);
  for (let at = -36; at <= 36; at += 8) {
    for (const x of [-42.6, 42.6])
      if (at > -29) box(x - 0.3, 0, at, 0.6, 0.8, 0.6, steel);
    box(at, 0, 42.3, 0.6, 0.8, 0.6, steel);
  }

  // Refrigerated units on the quay: long, tall faces to run along.
  for (const [x, z] of [[-18, 18], [9, 18]]) {
    box(x, 0, z, 1.2, 5, 12, white);
    box(x - 0.03, 3, z - 0.03, 1.26, 0.07, 12.06, red, false);
    for (let at = z + 1; at < z + 11; at += 2.5)
      box(x - 0.04, 0.4, at, 1.28, 1.6, 0.9, steel, false);
  }
  // Barriers that break up the long sight lines across the open quay.
  for (const [x, z, w, d] of [
    [-4, 32, 4, 0.8],
    [8, 35, 0.8, 4],
    [-20, 37, 4, 0.8],
    [34, 8, 0.8, 4],
    [-36, 18.6, 4, 0.8],
    [-10, -14, 4, 0.8],
    [2, -22, 0.8, 4],
  ])
    block(x, z, w, d, 1.1, concrete);
  // Crates climbing to a high perch in the south west.
  block(-32.3, 24, 3, 3, 1.2, timber);
  stack(-35, 24, "z", 1);
  stack(-37.4, 24, "z", 2);
  /** A round post, drum or pipe standing at (x, y, z). Solid ones block as a square. */
  const drum = (
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    material: THREE.Material,
    solid = true,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 14),
      material,
    );
    mesh.position.set(x, y + height / 2, z);
    group.add(mesh);
    if (solid) {
      const half = radius * 0.85;
      solids.push(
        new THREE.Box3(
          new THREE.Vector3(x - half, y, z - half),
          new THREE.Vector3(x + half, y + height, z + half),
        ),
      );
    }
  };

  /** A straight strut between two points, for bracing and cables. */
  const strut = (
    from: [number, number, number],
    to: [number, number, number],
    thick: number,
    material: THREE.Material,
  ) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(thick, thick, a.distanceTo(b)),
      material,
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.lookAt(b);
    group.add(mesh);
  };

  // The freighter's paintwork: boot topping, portholes, bulwark and mast.
  box(-30, 0, -29.01, 66, 0.5, 0.03, steel, false);
  for (let x = -28; x <= 34; x += 3) box(x, 1.05, -29.02, 0.45, 0.45, 0.03, glass, false);
  box(-30, DECK, -43.05, 66, 0.9, 0.12, hull, false);
  box(-30, DECK + 0.9, -43.08, 66, 0.1, 0.18, white, false);
  drum(-33, DECK, -36, 0.25, 9, white);
  box(-35, 9.5, -36.1, 4, 0.15, 0.2, white, false);
  // Bridge windows, and a band round the funnel.
  for (let x = 24.6; x < 33.5; x += 1.5) box(x, 3.3, -33.02, 1, 0.8, 0.04, glass, false);
  for (let x = 26.4; x < 31.5; x += 1.3) box(x, 5.9, -35.02, 0.9, 0.8, 0.04, glass, false);
  box(27.95, 9.6, -39.05, 2.5, 0.5, 2.5, white, false);
  box(27.95, 10.6, -39.05, 2.5, 0.2, 2.5, steel, false);

  // Two ship-to-shore cranes: four legs on the quay and a boom over the ship.
  for (const x of [-14, 12]) {
    for (const dx of [-4, 4]) {
      for (const z of [-24, -17]) box(x + dx - 0.45, 0, z - 0.45, 0.9, 18, 0.9, orange);
      // Sill, boom and the bracing between the legs.
      box(x + dx - 0.3, 6, -24, 0.6, 0.6, 7, orange, false);
      box(x + dx - 0.45, 18, -44, 0.9, 0.9, 27.45, orange, false);
      strut([x + dx, 6.3, -24], [x + dx, 18, -17], 0.3, orange);
      // The mast over the seaward legs, and the stays from its head.
      box(x + dx - 0.3, 18.9, -24.3, 0.6, 7, 0.6, orange, false);
      strut([x + dx, 25.8, -24], [x + dx, 18.8, -43], 0.25, steel);
      strut([x + dx, 25.8, -24], [x + dx, 18.8, -17], 0.25, steel);
    }
    for (const z of [-44, -36, -30, -24, -17]) box(x - 4, 18.1, z - 0.3, 8, 0.6, 0.6, orange, false);
    box(x - 4, 25.6, -24.3, 8, 0.6, 0.6, orange, false);
    // The trolley, its cables and the container it is lifting.
    box(x - 4, 17.3, -38.5, 8, 0.8, 2.2, steel, false);
    box(x - 4, 15.8, -37.4, 1.6, 1.5, 1.6, white, false);
    for (const cx of [-2.5, 2.4])
      for (const cz of [-38.3, -36.8]) box(x + cx, 11.8, cz, 0.1, 5.6, 0.1, steel, false);
    box(x - 3, 11.5, -38.6, 6, 0.3, 2.4, orange, false);
    box(x - 3, 9, -38.6, 6, 2.5, 2.4, paint[x < 0 ? 1 : 2], false);
  }

  // Warehouse windows, high up on both faces of the long walls.
  for (const x of [-40.03, -39.19, -18.83, -17.99]) {
    for (let z = -15; z < 15; z += 3.5) {
      if (z > -6.5 && z < 4.5) continue;
      box(x, 3.5, z, 0.02, 0.9, 1.8, glass, false);
    }
  }

  // Lamp posts round the quay.
  for (const [x, z] of [[-40, 22], [-12, 40], [14, 40], [40, 36], [42, -2], [-42, -24]]) {
    drum(x, 0, z, 0.18, 6, steel);
    box(x - 0.5, 6, z - 0.2, 1, 0.18, 0.4, steel, false);
    box(x - 0.4, 5.93, z - 0.15, 0.8, 0.07, 0.3, amber, false);
  }

  // Oil drums in huddles.
  for (const [x, z] of [[-24, -23], [7, 9], [32, 9], [-9, 36], [14, -4], [-37, 11]]) {
    drum(x, 0, z, 0.45, 1.1, barrel);
    drum(x + 0.95, 0, z + 0.2, 0.45, 1.1, paint[1]);
    drum(x + 0.4, 0, z + 1, 0.45, 1.1, barrel);
  }

  // Forklifts, parked where they were left.
  for (const [x, z] of [[-9, -20], [20, 7], [-28, 34]]) {
    box(x - 1, 0.25, z - 0.7, 2, 0.9, 1.4, orange);
    // The mast and forks stop bodies too.
    solid(x + 1, 0, z - 0.7, 1.2, 1.15, 1.4);
    for (const dx of [-0.7, 0.7]) {
      for (const dz of [-0.75, 0.55]) box(x + dx - 0.3, 0, z + dz, 0.6, 0.6, 0.2, steel, false);
      box(x - 0.9 + (dx > 0 ? 1 : 0), 1.15, z - 0.65, 0.08, 1.2, 0.08, steel, false);
      box(x + 1.05, 0, z + dx * 0.6 - 0.06, 0.12, 2.6, 0.12, steel, false);
      box(x + 1.1, 0.08, z + dx * 0.45 - 0.08, 1.1, 0.08, 0.16, steel, false);
    }
    box(x - 0.95, 2.3, z - 0.7, 1.15, 0.1, 1.4, steel, false);
  }

  // Beyond the rim: the sea, more ships and far cranes. Out of reach.
  box(-260, -3, -260, 520, 2.4, 520, mat(0x1e5f7a), false);
  // Foam lines on the swell.
  const foam = mat(0x9fc4cf);
  for (let i = 0; i < 90; i++) {
    const turn = i * 2.4;
    const far = 56 + ((i * 37) % 90);
    box(Math.cos(turn) * far - 2, -0.6, Math.sin(turn) * far, 4 + (i % 5), 0.02, 0.25, foam, false);
  }
  /** A ship out at sea, its bow toward +x, or toward +z when turned. */
  const ship = (cx: number, cz: number, length: number, turned: boolean) => {
    const half = length / 2;
    const to = (along: number, side: number): [number, number] =>
      turned ? [cx - side, cz + along] : [cx + along, cz + side];
    const outline: [number, number][] = [
      to(-half, -6),
      to(-half + 3, -8),
      to(half - 16, -8),
      to(half, 0),
      to(half - 16, 8),
      to(-half + 3, 8),
      to(-half, 6),
    ];
    prism(outline, -1, 1.6, steel);
    prism(outline, 0.6, 4.4, hull);
    prism(outline, 5, 0.3, deck);
    const slab = (
      along: number,
      y: number,
      long: number,
      high: number,
      wide: number,
      material: THREE.Material,
    ) => {
      const [x, z] = to(along + long / 2, 0);
      const [w, d] = turned ? [wide, long] : [long, wide];
      box(x - w / 2, y, z - d / 2, w, high, d, material, false);
    };
    // The bridge and funnel aft, then rows of cargo.
    slab(-half + 4, 5.3, 8, 6, 12, white);
    slab(-half + 4, 9.5, 8.1, 1, 12.1, glass);
    slab(-half + 6, 11.3, 3, 4, 3, orange);
    for (let along = -half + 15, i = 0; along < half - 22; along += 7, i++)
      slab(along, 5.3, 6, i % 3 === 0 ? 5 : 2.6, 11, paint[i % paint.length]);
  };
  ship(-95, -20, 70, true);
  ship(100, 10, 80, true);
  ship(-20, 105, 66, false);
  for (const x of [-60, -20, 30, 75]) {
    // Four legs, so that it reads as a crane from the side too.
    for (const dx of [-5, 5]) {
      for (const z of [-101, -79])
        box(x + dx, -1, z, 1.6, 30, 1.6, orange, false);
      box(x + dx, 14, -101, 1.2, 1.2, 23, orange, false);
    }
    box(x - 6, 29, -104, 14, 1.6, 30, orange, false);
  }
  group.name = "dockyard";

  const rooftops = [
    [-17, DECK, -33],
    [4, DECK, -40],
    [14, DECK, -33],
    [29, 5, -34],
    [8, TIER, 3.1],
    [20, TIER * 2, -14],
    [16, TIER * 2, 16.4],
    [29, TIER * 2, 33],
    [-37.4, TIER * 2, 24],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  return finish(new THREE.Vector3(0, 0, 40), rooftops);
}
