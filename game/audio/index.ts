import type { WeaponId } from "../arsenal";
import { buildBank } from "./bank";
import { Finale } from "./finale";
import { FightSong } from "./fight";
import { roomImpulse } from "./synth";

/**
 * All audio is synthesised into sample buffers once, then played back. Impacts
 * and mechanisms are built from filtered noise and very short resonances, with
 * a shared room reverb, so nothing sounds like a beep or a whistle.
 */
export class Sound {
  private context: AudioContext | null = null;
  private input: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private readonly bank = new Map<string, AudioBuffer[]>();
  private volume = 0.6;
  private music = 0.6;
  private readonly finale = new Finale();
  private readonly fight = new FightSong();
  /** Set by a sniper round, since it changes with the air temperature. */
  speedOfSound = 343;
  private wailing: AudioBufferSourceNode | undefined;
  /** A siren was cut off by a pause and is owed on resuming. */
  private sirenHeld = false;

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.context) {
      const context = new AudioContext();
      this.context = context;
      // The compressor keeps rapid fire from clipping.
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 6;
      compressor.release.value = 0.12;
      this.input = context.createGain();
      this.input.gain.value = this.volume;
      this.input.connect(compressor).connect(context.destination);
      this.reverb = context.createConvolver();
      this.reverb.buffer = roomImpulse(context);
      this.reverb.connect(this.input);
      buildBank(this.bank, context, context.sampleRate);
    }
    // iOS also leaves it "interrupted" after a call or a switch of app.
    if (this.context.state !== "running") void this.context.resume();
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.input) this.input.gain.value = volume;
  }

  setMusicVolume(volume: number) {
    this.music = volume;
    this.fight.setVolume(volume);
  }

  playFight() {
    this.fight.play(this.music);
  }

  /** Turns the fight song down: 1 is as set, 0 is silent. */
  fadeFight(level: number) {
    this.fight.setVolume(this.music * level);
  }

  stopMusic() {
    this.wailing?.stop();
    this.wailing = undefined;
    this.sirenHeld = false;
    this.fight.stop();
    this.finale.stop();
  }

  playFinale() {
    this.fight.stop();
    this.finale.play(this.music);
  }

  holdFinale(paused: boolean) {
    this.holdSiren(paused);
    this.finale.hold(paused);
    this.fight.hold(paused);
  }

  finaleBeat(seconds: number) {
    return this.finale.beat(seconds, this.music);
  }

  /** The motor and barrels of a rotary gun coming up to speed. */
  spinUp() {
    this.play("spin", { gain: 0.4, vary: 0.03 });
  }

  shot(weapon: WeaponId) {
    // Many overlapping shots, so each one is quieter.
    this.play(weapon, {
      gain: weapon === "minigun" ? 0.42 : 0.8,
      wet: weapon === "sniper" || weapon === "shotgun" ? 0.4 : 0.22,
      vary: weapon === "minigun" ? 0.015 : 0.04,
    });
  }

  /** Farther shots are quieter, duller and more reverberant. */
  enemyShot(distance: number, weapon: WeaponId = "rifle") {
    this.play(weapon, {
      gain: 0.45 * Math.max(0.15, 1 - distance / 45),
      wet: Math.min(0.7, 0.2 + distance / 60),
      lowpass: Math.max(900, 6500 - distance * 170),
      vary: 0.08,
    });
  }

  casing() {
    this.play("casing", {
      gain: 0.12,
      wet: 0.1,
      vary: 0.15,
      delay: Math.random() * 0.05,
    });
  }

  footstep() {
    this.play("step", { gain: 0.35, wet: 0.12, vary: 0.1 });
  }

  slide() {
    this.play("slide", { gain: 0.5, wet: 0.1, vary: 0.06 });
  }

  land(impact: number) {
    this.play("land", {
      gain: Math.min(0.8, impact * 0.09),
      wet: 0.15,
      vary: 0.05,
    });
  }

  empty() {
    this.play("click", { gain: 0.4 });
  }

  /** Magazine out, magazine in, then the action, spread over the reload time. */
  reload(seconds: number) {
    this.play("magOut", { gain: 0.5, delay: seconds * 0.1 });
    this.play("magIn", { gain: 0.65, delay: seconds * 0.55 });
    this.play("rack", { gain: 0.6, delay: seconds * 0.8 });
  }

  shell() {
    this.play("shell", { gain: 0.55, delay: 0.22, vary: 0.07 });
  }

  hit() {
    this.play("hit", { gain: 0.35, vary: 0.05 });
  }

  headshot() {
    this.play("headshot", { gain: 0.5, wet: 0.1 });
  }

  kill() {
    this.play("kill", { gain: 0.55, delay: 0.05 });
  }

  hurt() {
    this.play("hurt", { gain: 0.7, vary: 0.1 });
  }

  start() {
    this.play("horn", { gain: 0.3, wet: 0.2 });
  }

  end() {
    this.play("horn", { gain: 0.35, wet: 0.3, rate: 0.7 });
  }

  explosion(distance: number) {
    this.play("boom", {
      gain: Math.max(0.2, 1 - distance / 40),
      wet: 0.45,
      lowpass: Math.max(700, 8000 - distance * 220),
      vary: 0.08,
    });
  }

  /** The sniper rifle. `loudness` is 1 for a full power round. */
  suppressed(loudness: number) {
    this.play("suppressed", {
      gain: Math.min(0.9, 0.35 + loudness * 0.45),
      wet: 0.3,
      vary: 0.03,
    });
  }

  /** A rifle being brought up. */
  draw() {
    this.play("magIn", { gain: 0.4, rate: 0.8 });
  }

  bolt() {
    this.play("rack", { gain: 0.55, rate: 0.85 });
  }

  /** A hit, heard after the time the sound takes to travel back. */
  strike(kind: "flesh" | "masonry" | "plate", distance: number) {
    this.play(kind, {
      gain: Math.max(0.12, 0.8 - distance / 450),
      wet: Math.min(0.7, 0.15 + distance / 350),
      lowpass: Math.max(900, 7000 - distance * 18),
      delay: distance / this.speedOfSound,
      vary: 0.08,
    });
  }

  /** The rifle's report coming back off the buildings. */
  echo(loudness: number) {
    for (const [delay, gain] of [
      [0.45, 0.16],
      [0.95, 0.08],
      [1.6, 0.04],
    ])
      this.play("suppressed", {
        gain: gain * loudness,
        wet: 0.9,
        lowpass: 900,
        rate: 0.8,
        delay,
        vary: 0.05,
      });
  }

  /** A distant goon's rifle: its report arrives well after its bullet. */
  distantShot(distance: number) {
    this.play("rifle", {
      gain: Math.max(0.12, 0.6 - distance / 500),
      wet: Math.min(0.75, 0.25 + distance / 300),
      lowpass: Math.max(700, 6000 - distance * 22),
      delay: distance / this.speedOfSound,
      vary: 0.08,
    });
  }

  /** A round going by close. */
  crack() {
    this.play("crack", { gain: 0.45, wet: 0.2, vary: 0.15 });
  }

  siren() {
    const source = this.play("siren", { gain: 0.32, wet: 0.35 });
    this.wailing = source;
    // Once it has died away there is nothing left to hold.
    source?.addEventListener("ended", () => {
      if (this.wailing === source) this.wailing = undefined;
    });
  }

  private holdSiren(paused: boolean) {
    if (paused && this.wailing) {
      this.wailing.stop();
      this.wailing = undefined;
      this.sirenHeld = true;
    } else if (!paused && this.sirenHeld) {
      this.sirenHeld = false;
      this.siren();
    }
  }

  heartbeat() {
    this.play("heart", { gain: 0.6 });
  }

  breath(holding: boolean) {
    this.play(holding ? "inhale" : "exhale", { gain: 0.5, vary: 0.05 });
  }

  /** Cloth and air: climbing, vaulting, swinging. */
  whoosh() {
    this.play("slide", { gain: 0.25, rate: 2.1, vary: 0.1 });
  }

  pickup() {
    this.play("magIn", { gain: 0.5, rate: 1.35 });
  }

  dispose() {
    this.stopMusic();
    void this.context?.close();
    this.context = null;
    this.bank.clear();
  }

  private play(
    name: string,
    {
      gain = 1,
      wet = 0,
      vary = 0,
      rate = 1,
      delay = 0,
      lowpass = 0,
    }: {
      gain?: number;
      wet?: number;
      vary?: number;
      rate?: number;
      delay?: number;
      lowpass?: number;
    },
  ) {
    const takes = this.bank.get(name);
    if (!this.context || !this.input || !this.reverb || !takes) return;
    const source = this.context.createBufferSource();
    source.buffer = takes[Math.floor(Math.random() * takes.length)];
    source.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);

    const level = this.context.createGain();
    level.gain.value = gain;
    let head: AudioNode = source;
    if (lowpass) {
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = lowpass;
      head = source.connect(filter);
    }
    head.connect(level).connect(this.input);
    if (wet) {
      const send = this.context.createGain();
      send.gain.value = wet;
      level.connect(send).connect(this.reverb);
    }
    source.start(this.context.currentTime + delay);
    return source;
  }
}
