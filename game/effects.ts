import * as THREE from "three";
import { formatNumber } from "./format";

interface Particle {
  object: THREE.Object3D;
  velocity: THREE.Vector3;
  life: number;
  gravity: number;
  /** Scale added per second. */
  grow: number;
  /** Set for particles that own a material that fades out. */
  fade?: THREE.Material;
  /** Casings bounce off surfaces; the callback runs on the first bounce. */
  bounce?: () => void;
  bounced?: boolean;
}

const MAX_HOLES = 120;
const REDUCED_HOLES = 30;

/** Tracers, sparks, dust, bullet holes and ejected casings. */
export class Effects {
  private particles: Particle[] = [];
  private holes: THREE.Mesh[] = [];
  /** The number floating over each enemy, so that quick hits add up. */
  private readonly numbers = new WeakMap<object, DamageNumber>();
  /** Draws fewer particles and keeps fewer bullet holes. */
  reduced = false;
  private readonly sparkGeometry = new THREE.BoxGeometry(0.025, 0.025, 0.025);
  private readonly tracerGeometry = new THREE.BoxGeometry(0.012, 0.012, 1);
  private readonly puffGeometry = new THREE.SphereGeometry(0.05, 8, 6);
  private readonly casingGeometry = new THREE.CylinderGeometry(
    0.009,
    0.009,
    0.045,
    8,
  );
  private readonly holeGeometry = new THREE.CircleGeometry(0.035, 10);
  private readonly materials = {
    wall: unlit(0xffb060),
    bot: unlit(0xff3a3a),
    // A faint hot streak, and the thin smoke a heavy round leaves behind it.
    friendly: Object.assign(unlit(0xffe2ad), {
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    vapour: Object.assign(unlit(0xcfd6dc), {
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
    enemy: unlit(0xff5a2a),
    armour: unlit(0x4db8ff),
    casing: new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      metalness: 0.8,
      roughness: 0.35,
    }),
    hole: new THREE.MeshBasicMaterial({
      color: 0x0a0605,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  };

  constructor(private readonly scene: THREE.Scene) {}

  tracer(
    from: THREE.Vector3,
    to: THREE.Vector3,
    kind: "friendly" | "enemy" | "vapour",
    width = 1,
  ) {
    const length = from.distanceTo(to);
    if (length < 0.3) return;
    const mesh = new THREE.Mesh(this.tracerGeometry, this.materials[kind]);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    mesh.scale.set(width, width, length);
    // A real tracer is gone as fast as it passes; only the smoke hangs.
    const life = kind === "vapour" ? 0.3 : kind === "friendly" ? 0.025 : 0.045;
    this.add(mesh, { life });
  }

  impact(point: THREE.Vector3, kind: "wall" | "bot", normal?: THREE.Vector3) {
    for (let i = 0; i < (this.reduced ? 3 : 8); i++) {
      const mesh = new THREE.Mesh(this.sparkGeometry, this.materials[kind]);
      mesh.position.copy(point);
      const velocity = new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(1 + Math.random() * 2);
      if (normal) velocity.addScaledVector(normal, 2);
      this.add(mesh, {
        velocity,
        life: 0.12 + Math.random() * 0.22,
        gravity: 9,
      });
    }
  }

  /** Sparks, a drifting dust puff and a lasting bullet hole. */
  wallHit(point: THREE.Vector3, normal: THREE.Vector3, metal = false) {
    this.impact(point, "wall", normal);
    // Metal throws a second spray of sparks and raises less dust.
    if (metal) this.impact(point, "wall", normal);
    if (!this.reduced && !metal)
      this.puff(point, normal.clone().multiplyScalar(0.35), 0.3);

    const hole = new THREE.Mesh(this.holeGeometry, this.materials.hole);
    hole.position.copy(point).addScaledVector(normal, 0.004);
    hole.lookAt(point.clone().add(normal));
    hole.scale.setScalar(0.8 + Math.random() * 0.5);
    this.scene.add(hole);
    this.holes.push(hole);
    const limit = this.reduced ? REDUCED_HOLES : MAX_HOLES;
    while (this.holes.length > limit) this.holes.shift()!.removeFromParent();
  }

  /** Sparks and a short streak where a glancing round skips off. */
  ricochet(point: THREE.Vector3, direction: THREE.Vector3) {
    const reach = 0.8 + Math.random() * 1.4;
    this.tracer(
      point,
      point.clone().addScaledVector(direction, reach),
      "friendly",
    );
    for (let i = 0; i < (this.reduced ? 2 : 5); i++) {
      const mesh = new THREE.Mesh(this.sparkGeometry, this.materials.wall);
      mesh.position.copy(point);
      const velocity = new THREE.Vector3()
        .randomDirection()
        .addScaledVector(direction, 3)
        .multiplyScalar(2);
      this.add(mesh, { velocity, life: 0.2, gravity: 9 });
    }
  }

  /** Shows the damage done to a target, adding to a number still fresh. */
  damageNumber(
    target: DamageTarget,
    damage: number,
    head: boolean,
    armoured = false,
    /** A grenade's number is bigger and stays until the smoke clears. */
    blast = false,
  ) {
    const last = this.numbers.get(target);
    const fresh =
      last &&
      this.particles.some((p) => p.object === last.sprite && p.life > 0.45);
    const total = damage + (fresh ? last.total : 0);
    const headed = head || (fresh ? last.head : false);
    if (fresh) this.expire(last.sprite);

    const sprite = numberSprite(Math.round(total), headed, armoured);
    sprite.position.copy(target.position);
    sprite.position.y += 1.95;
    // Over the smoke and sparks, which are see-through too.
    sprite.renderOrder = 10;
    if (blast) sprite.scale.multiplyScalar(1.5);
    this.add(sprite, {
      velocity: new THREE.Vector3(0, 0.7, 0),
      life: blast ? 1.4 : 0.7,
      fade: sprite.material,
    });
    this.numbers.set(target, { sprite, total, head: headed });
  }

  /** A burst of blue shards as the last of an enemy's armour goes. */
  armourBreak(point: THREE.Vector3) {
    for (let i = 0; i < (this.reduced ? 8 : 20); i++) {
      const mesh = new THREE.Mesh(this.sparkGeometry, this.materials.armour);
      mesh.position.copy(point);
      mesh.scale.setScalar(1.5 + Math.random());
      const velocity = new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(2 + Math.random() * 3);
      this.add(mesh, { velocity, life: 0.35, gravity: 9 });
    }
  }

  explosion(point: THREE.Vector3) {
    for (let i = 0; i < (this.reduced ? 14 : 36); i++) {
      const mesh = new THREE.Mesh(
        this.sparkGeometry,
        this.materials[i % 2 ? "wall" : "enemy"],
      );
      mesh.position.copy(point);
      mesh.scale.setScalar(2 + Math.random() * 2);
      const velocity = new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(4 + Math.random() * 8);
      velocity.y = Math.abs(velocity.y);
      this.add(mesh, {
        velocity,
        life: 0.25 + Math.random() * 0.4,
        gravity: 12,
      });
    }
    for (let i = 0; i < (this.reduced ? 3 : 9); i++) {
      const drift = new THREE.Vector3().randomDirection().multiplyScalar(1.6);
      drift.y = Math.abs(drift.y) + 0.5;
      this.puff(point, drift, 0.55);
    }
  }

  /** The burst of light at an enemy's muzzle. */
  muzzleFlash(point: THREE.Vector3, toward: THREE.Vector3) {
    for (const [width, length, kind] of [
      [5, 0.34, "friendly"],
      [9, 0.12, "wall"],
    ] as const) {
      const mesh = new THREE.Mesh(this.sparkGeometry, this.materials[kind]);
      mesh.position.copy(point);
      mesh.lookAt(toward);
      mesh.rotateZ(Math.random() * Math.PI);
      mesh.scale.set(width, width, length / 0.025);
      mesh.translateZ(length / 2);
      this.add(mesh, { life: 0.05 });
    }
  }

  puff(
    point: THREE.Vector3,
    velocity: THREE.Vector3,
    opacity: number,
    color = 0x9a8a84,
  ) {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.puffGeometry, material);
    mesh.position.copy(point);
    this.add(mesh, { velocity, life: 0.5, grow: 4, fade: material });
  }

  casing(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    onBounce: () => void,
  ) {
    const mesh = new THREE.Mesh(this.casingGeometry, this.materials.casing);
    mesh.position.copy(position);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.add(mesh, { velocity, life: 3, gravity: 9.8, bounce: onBounce });
  }

  update(dt: number, solids: THREE.Box3[]) {
    const next = new THREE.Vector3();
    this.particles = this.particles.filter((particle) => {
      particle.life -= dt;
      if (particle.life <= 0) {
        this.remove(particle);
        return false;
      }
      const { object, velocity } = particle;
      velocity.y -= particle.gravity * dt;
      next.copy(object.position).addScaledVector(velocity, dt);

      if (
        particle.bounce &&
        solids.some((solid) => solid.containsPoint(next))
      ) {
        if (!particle.bounced) particle.bounce();
        particle.bounced = true;
        velocity.set(
          velocity.x * 0.5,
          Math.abs(velocity.y) * 0.35,
          velocity.z * 0.5,
        );
      } else {
        object.position.copy(next);
        if (particle.bounce && velocity.lengthSq() > 0.2)
          object.rotation.x += dt * 14;
      }

      if (particle.grow) object.scale.addScalar(particle.grow * dt);
      if (particle.fade)
        particle.fade.opacity *= Math.max(0, 1 - dt / particle.life);
      return true;
    });
  }

  clear() {
    for (const particle of this.particles) this.remove(particle);
    for (const hole of this.holes) hole.removeFromParent();
    this.particles = [];
    this.holes = [];
  }

  private add(
    object: THREE.Object3D,
    options: Partial<Omit<Particle, "object">> & { life: number },
  ) {
    this.scene.add(object);
    this.particles.push({
      velocity: new THREE.Vector3(),
      gravity: 0,
      grow: 0,
      ...options,
      object,
    });
  }

  private remove(particle: Particle) {
    particle.object.removeFromParent();
    const { fade } = particle;
    if (!fade) return;
    if (fade instanceof THREE.SpriteMaterial) fade.map?.dispose();
    fade.dispose();
  }

  private expire(object: THREE.Object3D) {
    const index = this.particles.findIndex((p) => p.object === object);
    if (index < 0) return;
    this.remove(this.particles[index]);
    this.particles.splice(index, 1);
  }
}

interface DamageTarget {
  position: THREE.Vector3;
}

interface DamageNumber {
  sprite: THREE.Sprite;
  total: number;
  head: boolean;
}

/** A number that stays the same size on screen however far off it is. */
function numberSprite(value: number, head: boolean, armoured: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const context = canvas.getContext("2d")!;
  context.font = `bold ${head ? 52 : 44}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 7;
  context.strokeStyle = "#120c0a";
  context.strokeText(String(value), 64, 34);
  // Blue wins over yellow: it says what was hit.
  context.fillStyle = armoured ? "#4db8ff" : head ? "#ffd23f" : "#ffffff";
  context.fillText(formatNumber(value), 64, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      sizeAttenuation: false,
      toneMapped: false,
    }),
  );
  sprite.scale.set(0.09, 0.045, 1);
  return sprite;
}

/** Full-brightness colour that ignores lights and tone mapping. */
function unlit(color: number) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}
