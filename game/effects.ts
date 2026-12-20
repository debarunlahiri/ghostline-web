import * as THREE from "three";

interface Particle {
  object: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  gravity: number;
  /** Scale added per second. */
  grow: number;
  /** Set for particles that own a material that fades out. */
  fade?: THREE.MeshBasicMaterial;
  /** Casings bounce off surfaces; the callback runs on the first bounce. */
  bounce?: () => void;
  bounced?: boolean;
}

const MAX_HOLES = 120;

/** Tracers, sparks, dust, bullet holes and ejected casings. */
export class Effects {
  private particles: Particle[] = [];
  private holes: THREE.Mesh[] = [];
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
    friendly: unlit(0xffd080),
    enemy: unlit(0xff5a2a),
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

  tracer(from: THREE.Vector3, to: THREE.Vector3, kind: "friendly" | "enemy") {
    const length = from.distanceTo(to);
    if (length < 0.3) return;
    const mesh = new THREE.Mesh(this.tracerGeometry, this.materials[kind]);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    mesh.scale.z = length;
    this.add(mesh, { life: 0.045 });
  }

  impact(point: THREE.Vector3, kind: "wall" | "bot", normal?: THREE.Vector3) {
    for (let i = 0; i < 8; i++) {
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
  wallHit(point: THREE.Vector3, normal: THREE.Vector3) {
    this.impact(point, "wall", normal);
    this.puff(point, normal.clone().multiplyScalar(0.35), 0.3);

    const hole = new THREE.Mesh(this.holeGeometry, this.materials.hole);
    hole.position.copy(point).addScaledVector(normal, 0.004);
    hole.lookAt(point.clone().add(normal));
    hole.scale.setScalar(0.8 + Math.random() * 0.5);
    this.scene.add(hole);
    this.holes.push(hole);
    if (this.holes.length > MAX_HOLES) this.holes.shift()!.removeFromParent();
  }

  explosion(point: THREE.Vector3) {
    for (let i = 0; i < 36; i++) {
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
    for (let i = 0; i < 9; i++) {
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

  puff(point: THREE.Vector3, velocity: THREE.Vector3, opacity: number) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x9a8a84,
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
    object: THREE.Mesh,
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
    particle.fade?.dispose();
  }
}

/** Full-brightness colour that ignores lights and tone mapping. */
function unlit(color: number) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}
