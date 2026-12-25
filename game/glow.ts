import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/** How far past white the lamps are pushed, so that only they and flashes glow. */
const BOOST = 2.2;

/**
 * A band of light crossing the screen: where it is, 0 at the left edge and 1 at
 * the right, and how wide the screen is in pixels. Below -0.5 there is none.
 */
const sweep = { at: { value: -1 }, width: { value: 1 } };

/** Teaches a lamp to light up only where the band is passing. */
function swept(material: THREE.MeshBasicMaterial) {
  if (material.userData.swept) return;
  material.userData.swept = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sweepAt = sweep.at;
    shader.uniforms.sweepWidth = sweep.width;
    shader.fragmentShader =
      "uniform float sweepAt;\nuniform float sweepWidth;\n" +
      shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        if (sweepAt > -0.5) {
          float gap = gl_FragCoord.x / sweepWidth - sweepAt;
          gl_FragColor.rgb *= 0.35 + 1.9 * exp(-gap * gap * 30.0);
        }`,
      );
  };
  material.customProgramCacheKey = () => "swept-lamp";
  material.needsUpdate = true;
}

/**
 * Sends the band across. `turns` counts crossings: left to right, then right to
 * left, and so on.
 */
export function sweepLamps(turns: number, width: number) {
  const along = turns % 1;
  const across = Math.floor(turns) % 2 === 0 ? along : 1 - along;
  // It starts and ends just off the screen.
  sweep.at.value = across * 1.4 - 0.2;
  sweep.width.value = width;
}

/** A level's lit strips, one material per colour. Signs are left readable. */
function lamps(group: THREE.Object3D) {
  const found = new Set<THREE.MeshBasicMaterial>();
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const { material } = object;
    if (!(material instanceof THREE.MeshBasicMaterial)) return;
    if (material.toneMapped || material.map) return;
    material.userData.base ??= material.color.clone();
    swept(material);
    found.add(material);
  });
  return [...found];
}

/** Puts the lamps in their own colours, brighter if they are to glow. */
export function boostLamps(group: THREE.Object3D, glow: boolean) {
  sweep.at.value = -1;
  for (const material of lamps(group))
    material.color
      .copy(material.userData.base)
      .multiplyScalar(glow ? BOOST : 1);
}

/**
 * One step of a dance. Sets the colour of lamp i of n and returns how bright it
 * is. Nothing flashes more than three times a second.
 */
type Dance = (
  colour: THREE.Color,
  seconds: number,
  i: number,
  n: number,
  bases: THREE.Color[],
) => number;

const wave = (turns: number) => Math.sin(turns * Math.PI * 2);

const DANCES: Dance[] = [
  // Rainbow: the hues turn, and the lamps pulse out of step.
  (colour, t, i, n) => {
    colour.offsetHSL(t * 0.45, 0, 0);
    return 1 + 0.45 * wave(t * 1.6 + i / n);
  },
  // Chase: one colour at a time is lit while the others wait.
  (_colour, t, i, n) => (Math.floor(t * 2.4) % n === i ? 1.6 : 0.2),
  // Swap: the colours trade places.
  (colour, t, i, n, bases) => {
    colour.copy(bases[(i + Math.floor(t * 2)) % n]);
    return 1.15;
  },
  // Heartbeat: two thumps and a rest, all together.
  (_colour, t) => {
    const beat = (t * 0.9) % 1;
    const thump = (at: number) => Math.max(0, 1 - Math.abs(beat - at) * 9);
    return 0.35 + 1.3 * Math.max(thump(0.12), thump(0.4));
  },
  // Sweep: every lamp takes the same colour, which runs round the wheel.
  (colour, t) => {
    colour.setHSL((t * 0.35) % 1, 1, 0.55);
    return 1.1 + 0.3 * wave(t);
  },
  // Shimmer: each lamp wanders on its own.
  (colour, t, i) => {
    colour.offsetHSL(0.08 * wave(t * 0.7 + i * 0.37), 0, 0);
    return 1 + 0.35 * wave(t * 1.3 + i * 0.61) + 0.3 * wave(t * 2.1 + i * 0.23);
  },
];

/** Dances the lamps. Each sector's clear gets the next dance in turn. */
export function danceLamps(
  group: THREE.Object3D,
  glow: boolean,
  seconds: number,
  sector: number,
) {
  const all = lamps(group);
  const bases: THREE.Color[] = all.map((material) => material.userData.base);
  const dance = DANCES[(sector - 1) % DANCES.length];
  all.forEach((material, i) => {
    material.color.copy(bases[i]);
    const level = dance(material.color, seconds, i, all.length, bases);
    material.color.multiplyScalar((glow ? BOOST : 1) * level);
  });
}

/**
 * The last sector's show, moved by the beat of its song. Calm until the chorus,
 * then a new colour and a hard pulse on every beat.
 */
export function finaleLamps(
  group: THREE.Object3D,
  glow: boolean,
  beat: number,
  dropped: boolean,
) {
  const all = lamps(group);
  const count = Math.floor(beat);
  // Bright on the beat, dying away before the next.
  const hit = (1 - (beat - count)) ** 2;
  // The pattern changes every four bars.
  const pattern = Math.floor(count / 16) % 3;
  all.forEach((material, i) => {
    let level = 0.3 + 0.8 * hit;
    let hue = (Math.floor(count / 4) * 0.23) % 1;
    if (dropped) {
      // All together, then every other lamp in turn, then a running rainbow.
      const lit = pattern !== 1 || (i + count) % 2 === 0;
      hue = (count * 0.17 + (pattern === 2 ? i / all.length : 0)) % 1;
      level = lit ? 0.35 + 1.6 * hit : 0.12;
    }
    material.color
      .setHSL(hue, 1, 0.55)
      .multiplyScalar((glow ? BOOST : 1) * level);
  });
}

/** Lets the lamps sink towards dark: 1 is as normal. */
export function dimLamps(
  group: THREE.Object3D,
  glow: boolean,
  level: number,
) {
  sweep.at.value = -1;
  for (const material of lamps(group))
    material.color
      .copy(material.userData.base)
      .multiplyScalar((glow ? BOOST : 1) * (0.1 + 0.9 * level));
}

/** Every lamp turns red and beats like a heart, to warn of low health. */
export function alarmLamps(
  group: THREE.Object3D,
  glow: boolean,
  seconds: number,
) {
  sweep.at.value = -1;
  const beat = (seconds * 0.9) % 1;
  const thump = (at: number) => Math.max(0, 1 - Math.abs(beat - at) * 9);
  const level = 0.3 + 1.2 * Math.max(thump(0.12), thump(0.4));
  for (const material of lamps(group))
    material.color.setHex(0xff1a10).multiplyScalar((glow ? BOOST : 1) * level);
}

/** Draws the world, then the gun over it, and blooms whatever is very bright. */
export class Glow {
  private readonly composer: EffectComposer;
  private readonly bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    0.3,
    0.3,
    0.95,
  );
  private readonly output = new OutputPass();
  private readonly gun: RenderPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    gunScene: THREE.Scene,
    gunCamera: THREE.Camera,
    samples: number,
  ) {
    // Drawing off screen loses the canvas's smoothing, so the target has its own.
    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples,
      }),
    );
    this.gun = new RenderPass(gunScene, gunCamera);
    this.gun.clear = false;
    this.gun.clearDepth = true;
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.gun);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.output);
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  }

  render(showGun: boolean) {
    this.gun.enabled = showGun;
    this.composer.render();
  }

  dispose() {
    this.bloom.dispose();
    this.output.dispose();
    this.composer.dispose();
  }
}
