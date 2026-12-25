import * as THREE from "three";

const BEAMS = 8;
const HEIGHT = 18;
const RADIUS = 1.3;
/** How far out from the player the lamps hang. */
const RING = 13;

/**
 * A beam is brightest at the lamp and where you look through most of it, and
 * fades to nothing at the floor and the edges, so it reads as light in haze
 * rather than a solid cone.
 */
const beamMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      colour: { value: new THREE.Color() },
      strength: { value: 0 },
    },
    vertexShader: `
      varying float along;
      varying vec3 facing;
      varying vec3 toEye;
      void main() {
        along = uv.y;
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        facing = normalMatrix * normal;
        toEye = -seen.xyz;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform float strength;
      varying float along;
      varying vec3 facing;
      varying vec3 toEye;
      void main() {
        float core = pow(abs(dot(normalize(facing), normalize(toEye))), 2.5);
        float fade = smoothstep(0.0, 0.75, along);
        gl_FragColor = vec4(colour, strength * core * fade);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

/** A soft round spot, white in the middle. */
export function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const fill = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, "rgba(255,255,255,1)");
  fill.addColorStop(0.25, "rgba(255,255,255,0.8)");
  fill.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = fill;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** Coloured spotlights that ring the player and swing with the music. */
export class Disco {
  private readonly group = new THREE.Group();
  private readonly beams: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>[] =
    [];
  /** The patch of floor each beam lands on. */
  private readonly pools: THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  >[] = [];
  private readonly geometry = new THREE.ConeGeometry(
    RADIUS,
    HEIGHT,
    32,
    1,
    true,
  );
  private readonly floor = new THREE.PlaneGeometry(RADIUS * 3, RADIUS * 3);
  private readonly spot = glowTexture();

  constructor(scene: THREE.Scene) {
    // The point of the cone is the lamp, up in the air.
    this.geometry.translate(0, -HEIGHT / 2, 0);
    this.floor.rotateX(-Math.PI / 2);
    for (let i = 0; i < BEAMS; i++) {
      const beam = new THREE.Mesh(this.geometry, beamMaterial());
      const pool = new THREE.Mesh(
        this.floor,
        new THREE.MeshBasicMaterial({
          map: this.spot,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      this.beams.push(beam);
      this.pools.push(pool);
      this.group.add(beam, pool);
    }
    this.group.visible = false;
    scene.add(this.group);
  }

  /** `beat` is the song's; `dropped` is true once the chorus has landed. */
  update(centre: THREE.Vector3, beat: number, dropped: boolean) {
    this.group.visible = true;
    const count = Math.floor(beat);
    const hit = (1 - (beat - count)) ** 2;
    const down = new THREE.Vector3();
    this.beams.forEach((beam, i) => {
      const angle = (i / BEAMS) * Math.PI * 2 + beat * 0.12;
      beam.position.set(
        centre.x + Math.cos(angle) * RING,
        centre.y + HEIGHT - 3,
        centre.z + Math.sin(angle) * RING,
      );
      // Neighbours swing opposite ways, once every four beats.
      const swing = Math.sin((beat * Math.PI) / 2 + i * Math.PI) * 0.42;
      beam.rotation.set(Math.sin(angle) * swing, 0, -Math.cos(angle) * swing);
      const { colour, strength } = beam.material.uniforms;
      colour.value.setHSL((i / BEAMS + count * 0.13) % 1, 1, 0.5);
      strength.value = dropped ? 0.22 + 0.33 * hit : 0.1 + 0.1 * hit;

      // Follow the beam down to the player's floor.
      down.set(0, -1, 0).applyEuler(beam.rotation);
      const pool = this.pools[i];
      pool.position
        .copy(beam.position)
        .addScaledVector(down, (beam.position.y - centre.y) / -down.y);
      pool.position.y = centre.y + 0.04;
      pool.material.color.copy(colour.value);
      pool.material.opacity = strength.value;
    });
  }

  hide() {
    this.group.visible = false;
  }

  dispose() {
    this.group.removeFromParent();
    this.geometry.dispose();
    this.floor.dispose();
    this.spot.dispose();
    for (const beam of this.beams) beam.material.dispose();
    for (const pool of this.pools) pool.material.dispose();
  }
}
