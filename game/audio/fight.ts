import { playSong, resumeSong, stopSong } from "./channel";

/**
 * The songs for the sector 10 fight. Each visit plays one of them, once. They
 * are not part of the project: put files at public/sector10/1.mp3 to 4.mp3, or
 * the fight has no music.
 */
const SONGS = [1, 2, 3, 4];
/** Under the gunfire, not over it. */
const LEVEL = 0.6;
/** Where the songs still to be heard are remembered between visits. */
const KEY = "ghostline.songs";

/**
 * Deals the songs like a shuffled pack: every one is heard before any comes
 * round again, and a new pack never opens with the song just played.
 */
function nextSong() {
  let left: number[] = [];
  let last = 0;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    left = (saved.left ?? []).filter((song: number) => SONGS.includes(song));
    last = saved.last ?? 0;
  } catch {
    // Blocked or unreadable storage just means a fresh pack.
  }
  if (left.length === 0) left = [...SONGS];
  const fresh = left.filter((song) => song !== last);
  const choices = fresh.length > 0 ? fresh : left;
  const song = choices[Math.floor(Math.random() * choices.length)];
  try {
    const rest = left.filter((other) => other !== song);
    localStorage.setItem(KEY, JSON.stringify({ left: rest, last: song }));
  } catch {
    // Then the next visit may repeat one.
  }
  return song;
}

export class FightSong {
  private song: HTMLAudioElement | null = null;
  private held = false;

  play(volume: number) {
    this.stop();
    this.song = new Audio(`/sector10/${nextSong()}.mp3`);
    this.setVolume(volume);
    this.held = false;
    playSong(this.song);
  }

  setVolume(volume: number) {
    if (this.song) this.song.volume = Math.min(1, volume * LEVEL);
  }

  /** Pauses with the game, and carries on with it. */
  hold(paused: boolean) {
    if (!this.song || paused === this.held) return;
    this.held = paused;
    if (paused) this.song.pause();
    else resumeSong(this.song);
  }

  stop() {
    stopSong(this.song);
    this.song = null;
  }
}
