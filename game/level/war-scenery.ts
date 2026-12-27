import * as THREE from "three";
import { canvasTexture } from "./textures";

/** The same scatter every time the map is built. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function speckle(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  count: number,
  size: number,
  dark: number,
  light: number,
) {
  for (let i = 0; i < count; i++) {
    const shade = Math.floor(dark + random() * (light - dark));
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.15 + random() * 0.45})`;
    const s = 1 + random() * size;
    ctx.fillRect(random() * 256, random() * 256, s, s * (0.5 + random()));
  }
}

function surface(
  draw: (ctx: CanvasRenderingContext2D, random: () => number) => void,
  seed: number,
) {
  const texture = canvasTexture(256, 256, (ctx) => draw(ctx, seeded(seed)));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Cracked render with patches fallen off and soot above the ground. */
export const plasterTexture = () =>
  surface((ctx, random) => {
    ctx.fillStyle = "#d6d0c6";
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, random, 3500, 3, 130, 240);
    ctx.fillStyle = "rgba(110,80,62,0.22)";
    for (let i = 0; i < 2; i++) {
      const x = random() * 220;
      const y = random() * 220;
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        const r = 8 + random() * 22;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(45,38,32,0.6)";
    for (let i = 0; i < 7; i++) {
      let x = random() * 256;
      let y = random() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 7; k++)
        ctx.lineTo((x += random() * 24 - 12), (y += random() * 20));
      ctx.stroke();
    }
  }, 11);

export const brickTexture = () =>
  surface((ctx, random) => {
    ctx.fillStyle = "#a9a097";
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 16; row++) {
      for (let x = row % 2 ? -16 : 0; x < 256; x += 32) {
        const shade = Math.floor(150 + random() * 105);
        ctx.fillStyle = `rgb(${shade},${Math.floor(shade * 0.86)},${Math.floor(shade * 0.8)})`;
        ctx.fillRect(x + 1, row * 16 + 1, 30, 14);
      }
    }
    speckle(ctx, random, 2200, 2, 60, 200);
  }, 23);

/** Dry earth: stones, ruts and darker patches. */
export const dirtTexture = () =>
  surface((ctx, random) => {
    ctx.fillStyle = "#cbc4b8";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) {
      const x = random() * 256;
      const y = random() * 256;
      const r = 14 + random() * 40;
      const patch = ctx.createRadialGradient(x, y, 0, x, y, r);
      patch.addColorStop(
        0,
        random() < 0.5 ? "rgba(90,75,55,0.35)" : "rgba(235,225,200,0.35)",
      );
      patch.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = patch;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(ctx, random, 6000, 2.5, 70, 235);
  }, 37);

/** A ragged, soft-edged clot of smoke. */
export function smokeTexture() {
  const random = seeded(71);
  return canvasTexture(128, 128, (ctx) => {
    for (let i = 0; i < 40; i++) {
      const x = 64 + (random() - 0.5) * 60;
      const y = 64 + (random() - 0.5) * 60;
      const r = 12 + random() * 22;
      const shade = Math.floor(35 + random() * 55);
      const clot = ctx.createRadialGradient(x, y, 0, x, y, r);
      clot.addColorStop(0, `rgba(${shade},${shade - 3},${shade - 6},0.32)`);
      clot.addColorStop(1, `rgba(${shade},${shade - 3},${shade - 6},0)`);
      ctx.fillStyle = clot;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}

/** A pale overcast sky with cloud, as an all-round picture. */
export function cloudSky() {
  const random = seeded(5);
  const texture = canvasTexture(1024, 512, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, "#4f74a6");
    gradient.addColorStop(0.35, "#93aecb");
    gradient.addColorStop(0.5, "#cfd1c8");
    gradient.addColorStop(1, "#7a6d58");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 512);
    for (let cloud = 0; cloud < 70; cloud++) {
      const x = random() * 1024;
      const y = 40 + random() * 190;
      for (let i = 0; i < 16; i++) {
        const px = x + (random() - 0.5) * 130;
        const py = y + (random() - 0.5) * 22;
        const r = 8 + random() * 28;
        const puff = ctx.createRadialGradient(px, py, 0, px, py, r);
        puff.addColorStop(0, "rgba(245,244,240,0.16)");
        puff.addColorStop(1, "rgba(245,244,240,0)");
        ctx.fillStyle = puff;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

/**
 * Everything outside the walls, and the loose growth inside them: hills, the
 * rest of the town, trees, scrub, rubble and power lines. Nothing here stops a
 * bullet or a body.
 */
export function addScenery(group: THREE.Group) {
  const random = seeded(91);
  const flat = (color: number) => new THREE.MeshLambertMaterial({ color });
  const dummy = new THREE.Object3D();
  const scatter = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    place: (i: number) => void,
  ) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      place(i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    group.add(mesh);
  };
  const inside = () => {
    // Along the walls only, so the streets stay clear to look down.
    const x = (random() < 0.5 ? -1 : 1) * (48 + random() * 10);
    return [x, -166 + random() * 285] as const;
  };
  /** A spot in a band beyond the boundary walls. */
  const outside = (near: number, far: number) => {
    const reach = near + random() * (far - near);
    const side = Math.floor(random() * 3);
    if (side === 0) return [-60 - reach, -240 + random() * 420] as const;
    if (side === 1) return [60 + reach, -240 + random() * 420] as const;
    return [-200 + random() * 400, -170 - reach] as const;
  };

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    flat(0x7b6e56),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.05;
  group.add(ground);

  scatter(new THREE.ConeGeometry(1, 1, 7), flat(0x76796f), 40, (i) => {
    const angle = (i / 40) * Math.PI * 2 + random() * 0.1;
    const height = 35 + random() * 75;
    dummy.position.set(
      Math.cos(angle) * 620,
      height / 2 - 4,
      Math.sin(angle) * 620 - 20,
    );
    dummy.scale.set(60 + random() * 80, height, 60 + random() * 80);
    dummy.rotation.y = random() * 6;
  });

  const block = new THREE.BoxGeometry(1, 1, 1);
  for (const color of [0x9d8c70, 0x8b6a56, 0x85877f]) {
    scatter(block, flat(color), 45, () => {
      const [x, z] = outside(10, 130);
      const h = 4 + random() * 9;
      dummy.position.set(x, h / 2 - 1, z);
      dummy.scale.set(6 + random() * 10, h, 6 + random() * 10);
      dummy.rotation.y = random() * 0.5 - 0.25;
    });
  }

  const trees: (readonly [number, number])[] = Array.from(
    { length: 90 },
    (_, i) => (i < 25 ? inside() : outside(3, 150)),
  );
  scatter(
    new THREE.CylinderGeometry(0.14, 0.24, 1, 6),
    flat(0x4a3826),
    trees.length,
    (i) => {
      dummy.position.set(trees[i][0], 1.4, trees[i][1]);
      dummy.scale.set(1, 2.8, 1);
    },
  );
  scatter(
    new THREE.IcosahedronGeometry(1, 1),
    flat(0x55633a),
    trees.length * 3,
    (i) => {
      const [x, z] = trees[Math.floor(i / 3)];
      dummy.position.set(
        x + random() * 1.6 - 0.8,
        2.9 + random() * 1.3,
        z + random() * 1.6 - 0.8,
      );
      dummy.scale.set(0.8 + random(), 0.6 + random() * 0.7, 0.8 + random());
    },
  );

  scatter(new THREE.ConeGeometry(0.3, 0.5, 5), flat(0x7a7a44), 220, () => {
    const [x, z] = inside();
    const s = 0.4 + random() * 0.8;
    dummy.position.set(x, 0.2 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.y = random() * 6;
  });
  scatter(new THREE.DodecahedronGeometry(0.2), flat(0x77706a), 260, () => {
    const [x, z] = inside();
    dummy.position.set(x, 0.05, z);
    dummy.scale.set(0.3 + random(), 0.2 + random() * 0.6, 0.3 + random());
    dummy.rotation.set(random() * 6, random() * 6, 0);
  });
  // Shell craters and scorched ground.
  const scorch = new THREE.MeshBasicMaterial({
    color: 0x241f19,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  scatter(new THREE.CircleGeometry(1, 14), scorch, 10, () => {
    const [x, z] = inside();
    dummy.position.set(x, 0.025 + random() * 0.01, z);
    dummy.rotation.x = -Math.PI / 2;
    const r = 0.8 + random() * 2.4;
    dummy.scale.set(r, r * (0.6 + random() * 0.5), 1);
  });

  const timber = flat(0x3d2f22);
  const poles = Array.from({ length: 9 }, (_, i) => -150 + i * 32);
  scatter(
    new THREE.CylinderGeometry(0.1, 0.14, 7.5, 6),
    timber,
    poles.length,
    (i) => {
      dummy.position.set(7.4, 3.75, poles[i]);
    },
  );
  scatter(block, timber, poles.length, (i) => {
    dummy.position.set(7.4, 7.2, poles[i]);
    dummy.scale.set(1.6, 0.1, 0.1);
  });
  scatter(block, flat(0x111111), (poles.length - 1) * 2, (i) => {
    const span = Math.floor(i / 2);
    dummy.position.set(i % 2 ? 6.7 : 8.1, 7.25, poles[span] + 16);
    dummy.scale.set(0.025, 0.025, 32);
  });
}
