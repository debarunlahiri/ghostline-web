import * as THREE from "three";
import { mergeByMaterial } from "../merge";
import type { Level } from "./types";
import { METAL, SUBSTANCE } from "./types";
import { prepareShadows, tiledBox } from "./geometry";
import { asphaltTexture, corrugatedTexture, panelTexture } from "./textures";
import {
  addScenery,
  brickTexture,
  cloudSky,
  dirtTexture,
  plasterTexture,
  smokeTexture,
} from "./war-scenery";

export interface WarzoneLevel extends Level {
  /** Where goons on foot begin, and patrol around. */
  posts: THREE.Vector3[];
  /** Watchtower platforms; a goon up there stays up there. */
  towers: THREE.Vector3[];
  /** Where civilians begin. */
  streets: THREE.Vector3[];
  /** Places out of the nest's sight that civilians run to. */
  hides: THREE.Vector3[];
  /** Where backup drives in from. */
  gates: THREE.Vector3[];
  /** Moves flags and smoke with the wind, and flashes the alarm beacons. */
  blow(wind: THREE.Vector3, time: number, alarm: boolean): void;
}

const WIDTH = 120;
const NORTH = -170;
const SOUTH = 150;

const at = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z);

/**
 * A shelled town seen from a rooftop at its south end. Everything runs away
 * from the nest, so ranges go from about 60 metres out to nearly 300.
 */
export function buildWarzone(): WarzoneLevel {
  const group = new THREE.Group();
  const solids: THREE.Box3[] = [];
  const panel = panelTexture();
  const ribs = corrugatedTexture();
  const asphalt = asphaltTexture();
  const mat = (color: number, map: THREE.Texture = panel) =>
    new THREE.MeshLambertMaterial({ color, map });

  const render = plasterTexture();
  const bricks = brickTexture();
  const earth = mat(0x93815f, dirtTexture());
  const road = mat(0x55524c, asphalt);
  const plaster = mat(0xc9b28c, render);
  const brick = mat(0xb07258, bricks);
  const concrete = mat(0x9a9c96, render);
  const dark = mat(0x3a3129);
  const burnt = mat(0x2e2a28, ribs);
  const rust = mat(0x8a4b2e, ribs);
  const blue = mat(0x3f6078, ribs);
  const sand = mat(0xa8935f);
  const wood = mat(0x6b4a2f);
  const white = mat(0xe6e2d6, render);
  const paving = mat(0xb9a178, panel);
  const gravel = mat(0x6f6c66, asphalt);
  const awnings = [mat(0xc0392b), mat(0x2c7a7b), mat(0xd69e2e)];

  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    solid = true,
    metal = false,
  ) => {
    const mesh = new THREE.Mesh(tiledBox(w, h, d, 2.5), material);
    mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
    group.add(mesh);
    if (!solid) return;
    const bounds = new THREE.Box3(at(x, z, y), at(x + w, z + d, y + h));
    solids.push(bounds);
    if (metal) METAL.add(bounds);
    SUBSTANCE.set(
      bounds,
      metal
        ? "steel"
        : material === wood || material === dark
          ? "wood"
          : material === sand
            ? "sand"
            : material === brick
              ? "brick"
              : material === earth
                ? "earth"
                : "concrete",
    );
  };

  // Ground, road and the walls round the town.
  box(-WIDTH / 2, -1, NORTH, WIDTH, 1, SOUTH - NORTH, earth);
  box(-5, 0, NORTH, 10, 0.01, 282, road, false);
  for (let z = NORTH + 4; z < 110; z += 7)
    box(-0.12, 0.012, z, 0.24, 0.005, 3, plaster, false);
  box(-WIDTH / 2 - 1, 0, NORTH - 1, WIDTH + 2, 6, 1, concrete);
  box(-WIDTH / 2 - 1, 0, SOUTH, WIDTH + 2, 6, 1, concrete);
  box(-WIDTH / 2 - 1, 0, NORTH, 1, 6, SOUTH - NORTH, concrete);
  box(WIDTH / 2, 0, NORTH, 1, 6, SOUTH - NORTH, concrete);

  // ---- The nest: a nine metre block with stairs up its back. ----
  box(-10, 0, 128, 24, 9, 13, concrete);
  // The parapet, with two slits to shoot through while lying down.
  for (const [x, w] of [
    [-10, 6.3],
    [-3.1, 6.2],
    [3.7, 10.3],
  ])
    box(x, 9, 128, w, 1, 0.4, brick);
  box(-10, 9, 128.4, 0.4, 1, 12.6, brick);
  box(13.6, 9, 128.4, 0.4, 1, 12.6, brick);
  box(-9.6, 9, 140.6, 18.6, 1, 0.4, brick);
  box(12, 9, 140.6, 1.6, 1, 0.4, brick);
  for (let i = 0; i < 23; i++)
    box(-12 + i, 0, 141, 1, Math.min(9, 0.4 * (i + 1)), 2, concrete);
  box(-7, 9, 131, 1.6, 0.55, 0.7, sand);
  box(7, 9, 130.5, 1.6, 0.55, 0.7, sand);
  box(11, 9, 134, 1.4, 1.4, 1.4, wood);

  const hides: THREE.Vector3[] = [];

  /**
   * A roofless shell of a house, centred on (cx, cz). The band along the top
   * of its front is painted to say which district it stands in.
   */
  const house = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    material: THREE.Material,
    trim: THREE.Material,
    shelter = true,
  ) => {
    const x = cx - w / 2;
    const z = cz - d / 2;
    const front = z + d - 0.4;
    // The front faces the nest: a sill, window gaps and what is left above.
    box(x, 0, front, w, 1.2, 0.4, material);
    for (let px = 0; px <= w - 1.4; px += (w - 1.4) / 3)
      box(x + px, 1.2, front, 1.4, 1.2, 0.4, material);
    box(x, 2.4, front, w, h - 2.4, 0.4, material);
    box(x, h - 0.55, front + 0.4, w, 0.55, 0.08, trim, false);
    // The back has a wide doorway, and each side a narrow one.
    box(x, 0, z, w / 2 - 1.1, h, 0.4, material);
    box(cx + 1.1, 0, z, w / 2 - 1.1, h, 0.4, material);
    for (const side of [x, x + w - 0.4]) {
      box(side, 0, z + 0.4, 0.4, h, d / 2 - 1.4, material);
      box(side, 0, cz + 1, 0.4, h, d / 2 - 1.4, material);
    }
    box(cx + w / 4, 0, cz, 1.2, 0.5, 1, concrete);
    // Frames round the windows.
    for (let px = 0; px <= w - 1.4; px += (w - 1.4) / 3) {
      box(x + px, 1.2, front + 0.4, 1.4, 0.08, 0.14, concrete, false);
      box(x + px + 1.4, 1.2, front + 0.38, 0.08, 1.2, 0.06, dark, false);
    }
    if (shelter)
      hides.push(
        at(cx - w / 2 + 1.2, front - 0.8),
        at(cx + w / 2 - 1.2, front - 0.8),
      );
  };

  // The town is laid out in bands, each a street apart and each its own
  // colour, so that a glance says where something is and how far.

  // Outskirts, under 100 m: two lone houses.
  house(-24, 62, 12, 9, 4.5, plaster, wood);
  house(26, 62, 12, 9, 4.5, plaster, wood);

  // Market, 100 to 150 m: red trim.
  house(-42, 4, 12, 10, 5, plaster, awnings[0]);
  house(42, 4, 12, 10, 5, plaster, awnings[0]);

  // Homes, 150 to 200 m: white with blue trim, in two matching rows.
  for (const side of [-1, 1]) {
    house(20 * side, -40, 12, 9, 4.5, white, blue);
    house(38 * side, -56, 12, 9, 5.5, white, blue);
  }

  // The goons' headquarters, beyond 250 m, closes off the end of the road.
  house(0, -150, 24, 12, 7, concrete, awnings[2], false);
  house(-30, -140, 14, 10, 5, concrete, awnings[2], false);
  house(30, -140, 14, 10, 5, concrete, awnings[2], false);

  /** A wrecked truck, long side along x when `across`. */
  const truck = (x: number, z: number, across = false) => {
    if (across) {
      box(x, 0.5, z, 4.5, 1.9, 2.4, burnt, true, true);
      box(x + 4.6, 0.5, z, 1.8, 1.5, 2.4, rust, true, true);
      for (const wx of [0.3, 2.9, 5.1])
        box(x + wx, 0, z - 0.1, 0.9, 0.8, 2.6, burnt);
    } else {
      box(x, 0.5, z, 2.4, 1.9, 4.5, burnt, true, true);
      box(x, 0.5, z + 4.6, 2.4, 1.5, 1.8, rust, true, true);
      for (const wz of [0.3, 2.9, 5.1])
        box(x - 0.1, 0, z + wz, 2.6, 0.8, 0.9, burnt);
    }
  };
  // A wreck or two on the road, for cover.
  truck(-4, -8);
  truck(2, -100);

  // Depot, 200 to 250 m: containers in ranks, with aisles to see down.
  for (const side of [-1, 1])
    for (const [i, x] of [18, 29, 40].entries())
      for (const z of [-92, -112])
        box(
          x * side - 1.25,
          0,
          z,
          2.5,
          2.6,
          6,
          i % 2 ? rust : blue,
          true,
          true,
        );
  truck(-13, -86, true);
  truck(7, -110, true);

  // A few sandbag walls, one line to each district.
  for (const [x, z] of [
    [-16, 46],
    [11, 46],
    [-32, 18],
    [27, 18],
    [-12, -52],
    [7, -52],
    [-11, -84],
    [6, -84],
    [-12, -134],
    [7, -134],
  ])
    box(x, 0, z, 5, 1.1, 0.8, sand);
  // Rubble only along the walls, scattered the same way every time.
  for (let i = 0; i < 30; i++) {
    const x = (i % 2 ? 1 : -1) * (50 + ((i * 47) % 8));
    const z = ((i * 83) % 271) - 164;
    const size = 0.25 + ((i * 29) % 10) / 14;
    box(x, 0, z, size * 1.6, size * 0.6, size, i % 3 ? concrete : brick, false);
  }

  // The market square: stalls in two straight rows either side of the road.
  [-24, -13, 10, 21].forEach((x, i) => {
    [-8, 9].forEach((z, row) => {
      for (const dx of [0, 2.8])
        for (const dz of [0, 1.8])
          box(x + dx, 0, z + dz, 0.12, 2.3, 0.12, wood, false);
      box(x, 0, z + 1.2, 3, 0.9, 0.8, wood);
      box(x - 0.3, 2.3, z - 0.2, 3.6, 0.12, 2.4, awnings[(i + row) % 3], false);
    });
  });

  // Cross streets a set distance apart, to judge range by.
  for (const z of [29, -21, -71, -121])
    box(-WIDTH / 2, 0, z - 3, WIDTH, 0.008, 6, road, false);
  // Paving sets the market and the depot apart from bare earth.
  for (const x of [-34, 6]) {
    box(x, 0, -17, 28, 0.006, 42, paving, false);
    box(x === 6 ? 6 : -48, 0, -117, 42, 0.006, 42, gravel, false);
  }

  // Two landmarks to steer by: a clock tower and a water tower.
  box(44.5, 0, -46, 3, 13, 3, white);
  box(44.2, 13, -46.3, 3.6, 1.2, 3.6, awnings[0], false);
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 20),
    new THREE.MeshBasicMaterial({ color: 0x14141a }),
  );
  dial.position.set(46, 11, -42.95);
  group.add(dial);
  for (const dx of [-2.4, 2.2])
    for (const dz of [-2.4, 2.2])
      box(-48 + dx, 0, -132 + dz, 0.25, 11, 0.25, dark);
  box(-51, 11, -135, 6, 3.5, 6, rust, false);

  const towers: THREE.Vector3[] = [];
  for (const [x, z] of [
    [32, -12],
    [-50, -84],
    [18, -130],
  ]) {
    for (const dx of [-1.4, 1.2])
      for (const dz of [-1.4, 1.2]) box(x + dx, 0, z + dz, 0.2, 3.8, 0.2, wood);
    box(x - 1.6, 3.8, z - 1.6, 3.2, 0.2, 3.2, wood);
    box(x - 1.6, 4, z + 1.5, 3.2, 0.8, 0.1, wood);
    for (const dx of [-1.6, 1.5]) box(x + dx, 4, z - 1.6, 0.1, 0.8, 3.1, wood);
    box(x - 1.7, 6.3, z - 1.7, 3.4, 0.12, 3.4, rust, false);
    for (const dx of [-1.6, 1.5])
      box(x + dx, 4, z - 1.6, 0.1, 2.3, 0.1, wood, false);
    towers.push(at(x, z, 4));
  }

  // ---- Wind you can read: flags and smoke. ----
  const flags: { pivot: THREE.Group; cloth: THREE.Group }[] = [];
  const red = new THREE.MeshLambertMaterial({
    color: 0xe8412c,
    side: THREE.DoubleSide,
  });
  for (const [x, z] of [
    [-6.5, 80],
    [6.5, 12],
    [-6.5, -40],
    [6.5, -96],
    [-6.5, -138],
  ]) {
    box(x - 0.08, 0, z - 0.08, 0.16, 5, 0.16, concrete, false);
    const pivot = new THREE.Group();
    pivot.position.set(x, 4.8, z);
    const cloth = new THREE.Group();
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.8), red);
    sheet.position.set(0.9, -0.4, 0);
    cloth.add(sheet);
    pivot.add(cloth);
    group.add(pivot);
    flags.push({ pivot, cloth });
  }

  const smoke = new THREE.Group();
  const soft = smokeTexture();
  // The fires are beyond the walls, so their smoke never hides the streets.
  const columns = [at(-80, -30), at(82, -100), at(12, -195)];
  const PUFFS = 22;
  // Each wisp faces the eye and fades on its own as it rises.
  for (let i = 0; i < columns.length * PUFFS; i++) {
    const material = new THREE.SpriteMaterial({
      map: soft,
      transparent: true,
      depthWrite: false,
    });
    material.rotation = i * 2.4;
    smoke.add(new THREE.Sprite(material));
  }
  group.add(smoke);

  // Beacons on poles that flash once the alarm is raised.
  const beacons = new THREE.Group();
  const lamp = new THREE.MeshBasicMaterial({
    color: 0xff2a1a,
    toneMapped: false,
  });
  const bulb = new THREE.SphereGeometry(0.4, 10, 8);
  for (const [x, z] of [
    [-34, 22],
    [-34, -30],
    [34, -78],
    [12, -126],
  ]) {
    box(x - 0.1, 0, z - 0.1, 0.2, 7, 0.2, concrete, false);
    const light = new THREE.Mesh(bulb, lamp);
    light.position.set(x, 7.3, z);
    beacons.add(light);
  }
  beacons.visible = false;
  group.add(beacons);

  const ambient = new THREE.HemisphereLight(0xdfe8ff, 0x7a6650, 1.7);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  sun.position.set(12, 24, 10);
  group.add(ambient, sun);

  mergeByMaterial(group);
  prepareShadows(group, sun, new THREE.Vector3(0, 0, -10), 180);

  addScenery(group);
  const sky = cloudSky();

  const level: WarzoneLevel = {
    group,
    solids,
    spawns: [],
    start: at(-3.4, 129, 9),
    bounds: {
      minX: -WIDTH / 2,
      minZ: NORTH,
      width: WIDTH,
      depth: SOUTH - NORTH,
    },
    sky,
    fog: new THREE.Fog(0xc6c8bd, 90, 820),
    sun,
    // In turn from each district, so even a few goons are spread about.
    posts: [
      at(-18, 4),
      at(10, -48),
      at(-12, -100),
      at(14, -132),
      at(14, 50),
      at(28, 8),
      at(-28, -48),
      at(12, -90),
      at(-14, -134),
      at(-20, 44),
      at(-8, -14),
      at(46, -28),
      at(-46, -102),
      at(-42, -156),
      at(36, -160),
    ],
    towers,
    // Civilians keep to the market and the homes.
    streets: [
      at(-18, -2),
      at(-8, 2),
      at(8, 2),
      at(16, -2),
      at(-24, 14),
      at(14, 16),
      at(-10, 18),
      at(27, -4),
      at(0, 8),
      at(0, 20),
      at(-12, -32),
      at(12, -32),
      at(-28, -34),
      at(29, -34),
      at(0, -48),
      at(-29, -62),
      at(29, -62),
      at(-8, -62),
      at(8, -28),
      at(-30, 29),
    ],
    hides,
    // Backup drives in along the cross streets and from the far end.
    gates: [at(-56, -71), at(56, -21), at(0, -166), at(-56, 29), at(56, 29)],
    // The town has one look, whatever the sector.
    setTheme() {},
    blow(wind, time, alarm) {
      const speed = Math.hypot(wind.x, wind.z);
      for (const { pivot, cloth } of flags) {
        // The flag's own +x streams downwind.
        pivot.rotation.y = Math.atan2(-wind.z, wind.x);
        const flap = Math.sin(time * (3 + speed) + pivot.position.z) * 0.08;
        cloth.rotation.z = -1.35 * Math.max(0, 1 - speed / 8) + flap;
        cloth.rotation.y = flap * 1.5;
      }
      smoke.children.forEach((puff, i) => {
        const column = columns[Math.floor(i / PUFFS)];
        const age = (time * 0.07 + (i % PUFFS) / PUFFS) % 1;
        const seconds = age / 0.07;
        // It billows and breaks up as it climbs.
        const churn = Math.sin(i * 7.3 + time * 0.6) * (0.4 + age * 3);
        puff.position.set(
          column.x + wind.x * seconds * age * 0.7 + churn,
          column.y + 1 + age * 24 + Math.sin(i * 3.1) * age * 2,
          column.z + wind.z * seconds * age * 0.7 + Math.cos(i * 5.7) * age * 3,
        );
        puff.scale.setScalar(1.5 + age * 9 + Math.sin(i * 11.3));
        const { material } = puff as THREE.Sprite;
        material.opacity = 0.5 * Math.min(1, age * 8) * (1 - age) ** 1.3;
      });
      beacons.visible = alarm && Math.sin(time * 9) > 0;
    },
    dispose() {
      for (const puff of smoke.children)
        (puff as THREE.Sprite).material.dispose();
      soft.dispose();
      sky.dispose();
    },
  };
  // So the smoke stands in its columns before the first round.
  level.blow(new THREE.Vector3(1, 0, 0), 0, false);
  return level;
}
