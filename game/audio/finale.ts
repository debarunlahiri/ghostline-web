import { playSong, resumeSong, stopSong } from "./channel";

/**
 * The song over the last sector's light show. It is not part of the project:
 * put a file at public/finale.mp3. Without one the show runs silently, on the
 * same timing.
 */
const SRC = "/finale.mp3";
/** Measured from the song: its tempo, and where the first beat falls. */
const BPM = 112;
const FIRST_BEAT = 0.1;
/** Start in the build-up, sixteen beats before the chorus lands. */
const FROM = 35.45;
export const DROP_BEAT = 82;
export const FINALE_SECONDS = 36;
/** The pause to take it in before the show begins. */
export const INTRO_SECONDS = 4.5;
const FADE = 2.5;

export class Finale {
  private song: HTMLAudioElement | null = null;
  private held = false;

  play(volume: number) {
    this.stop();
    this.song = new Audio(SRC);
    this.song.volume = Math.min(1, volume);
    this.song.currentTime = FROM;
    this.held = false;
    playSong(this.song);
  }

  /** Pauses with the game, and carries on with it. */
  hold(paused: boolean) {
    if (!this.song || paused === this.held) return;
    this.held = paused;
    if (paused) this.song.pause();
    else resumeSong(this.song);
  }

  /**
   * The beat the show is on, counted from the start of the song. It follows the
   * song itself, or `seconds` into the show when the song is not playing.
   */
  beat(seconds: number, volume: number) {
    const playing = this.song && this.song.currentTime > FROM;
    const time = playing ? this.song!.currentTime : FROM + seconds;
    if (this.song)
      this.song.volume =
        Math.min(1, volume) *
        Math.max(0, Math.min(1, (FROM + FINALE_SECONDS - time) / FADE));
    return ((time - FIRST_BEAT) * BPM) / 60;
  }

  stop() {
    stopSong(this.song);
    this.song = null;
  }
}
