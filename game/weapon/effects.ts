import * as THREE from "three";
import { glowTexture } from "./textures";

export const FLASH_SECONDS = 0.055;

/** A hot core, a spiked star and two crossed tongues of flame. */
export function buildFlash() {
  const material = (color: number, map?: THREE.Texture) =>
    new THREE.MeshBasicMaterial({
      color,
      map: map ?? null,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
  const glow = glowTexture(
    "rgba(255, 250, 225, 1)",
    "rgba(255, 150, 40, 0.55)",
  );
  const core = material(0xffffff, glow);
  const spikes = material(0xffa23a);
  const flame = material(0xffc060, glow);

  const group = new THREE.Group();
  const points = Array.from({ length: 14 }, (_, i) => {
    const radius = i % 2 ? 0.018 : i % 4 ? 0.06 : 0.09;
    const angle = (i * Math.PI) / 7;
    return new THREE.Vector2(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
    );
  });
  const star = new THREE.Mesh(
    new THREE.ShapeGeometry(new THREE.Shape(points)),
    spikes,
  );
  const heart = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), core);
  heart.position.z = 0.004;

  const tongues = new THREE.Group();
  for (const roll of [0, Math.PI / 2]) {
    const plane = new THREE.PlaneGeometry(0.07, 0.24);
    plane.rotateX(-Math.PI / 2);
    plane.translate(0, 0, -0.09);
    const tongue = new THREE.Mesh(plane, flame);
    tongue.rotation.z = roll;
    tongues.add(tongue);
  }
  group.add(star, heart, tongues);
  group.visible = false;

  return {
    group,
    /** Gives each shot its own look. */
    shape(length: number) {
      star.rotation.z = Math.random() * Math.PI * 2;
      tongues.rotation.z = Math.random() * Math.PI;
      tongues.scale.set(1, 1, length);
    },
    /** `heat` runs from 1 at the shot to 0. */
    light(heat: number, size: number) {
      group.visible = heat > 0;
      group.scale.setScalar(size * (1.25 - heat * 0.35));
      core.opacity = Math.sqrt(heat);
      spikes.opacity = heat;
      flame.opacity = Math.sqrt(heat) * 0.85;
    },
  };
}

/** Wisps that curl off a barrel which has been working hard. */
export function buildSmoke() {
  const texture = glowTexture(
    "rgba(210, 205, 200, 0.9)",
    "rgba(170, 165, 160, 0.4)",
  );
  const group = new THREE.Group();
  const wisps = Array.from({ length: 16 }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      }),
    );
    sprite.visible = false;
    group.add(sprite);
    return { sprite, age: 1, drift: 0 };
  });
  let heat = 0;
  let since = 1;
  let wait = 0;

  return {
    group,
    fired(size: number) {
      heat = Math.min(1.5, heat + size * 0.11);
      since = 0;
    },
    clear() {
      heat = 0;
      for (const wisp of wisps) {
        wisp.age = 1;
        wisp.sprite.visible = false;
      }
    },
    update(dt: number, muzzle: THREE.Vector3) {
      since += dt;
      wait -= dt;
      heat = Math.max(0, heat - dt * 0.45);
      // Held back while firing, when the flash would hide it anyway.
      if (heat > 0.25 && since > 0.09 && wait <= 0) {
        const free = wisps.find((wisp) => wisp.age >= 1);
        if (free) {
          free.age = 0;
          free.drift = (Math.random() - 0.5) * 0.05;
          free.sprite.position.copy(muzzle);
          wait = 0.07;
        }
      }
      for (const wisp of wisps) {
        if (wisp.age >= 1) continue;
        wisp.age += dt * 1.3;
        const { sprite, age } = wisp;
        sprite.visible = age < 1;
        sprite.position.x += wisp.drift * dt;
        sprite.position.y += 0.09 * dt;
        sprite.scale.setScalar(0.02 + age * 0.09);
        sprite.material.opacity =
          0.32 * Math.max(0, 1 - age) * Math.min(1, age * 6);
      }
    },
  };
}
