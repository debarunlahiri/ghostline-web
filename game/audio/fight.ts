import { playSong, resumeSong, stopSong } from "./channel";

/**
 * The songs for the sector 10 fight. A visit plays them all, one after another
 * in a random order, and none of them twice. They are not part of the project:
 * put files at public/sector10/1.mp3 to 4.mp3. A missing one is passed over.
 */
const SONGS = [1, 2, 3, 4];
/** Under the gunfire, not over it. */
const LEVEL = 0.6;
/** Where the song heard last is remembered between visits. */
const KEY = "ghostline.songs";

/** All the songs in a random order, not opening with the one heard last. */
function shuffled() {
  const order = [...SONGS];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let last = 0;
  try {
    last = JSON.parse(localStorage.getItem(KEY) ?? "{}").last ?? 0;
  } catch {
    // Blocked or unreadable storage just means any song may open.
  }
  if (order[0] === last) order.push(order.shift()!);
  return order;
}

function remember(song: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ last: song }));
  } catch {
    // Then the next visit may open with the same one.
  }
}

export class FightSong {
  private song: HTMLAudioElement | null = null;
  /** The songs this visit has still to play. */
  private queue: number[] = [];
  private volume = 0;
  private held = false;

  play(volume: number) {
    this.stop();
    this.queue = shuffled();
    // One element for the whole visit: phones only let a song start by itself
    // on an element that has already played.
    const song = new Audio();
    const advance = () => {
      if (this.song === song) this.next();
    };
    song.addEventListener("ended", advance);
    // A file that is missing or will not play.
    song.addEventListener("error", advance);
    this.song = song;
    this.held = false;
    this.setVolume(volume);
    this.next();
  }

  setVolume(volume: number) {
    this.volume = Math.min(1, volume * LEVEL);
    if (this.song) this.song.volume = this.volume;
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
    this.queue = [];
  }

  /** Puts on the next song, or leaves it quiet once all have been played. */
  private next() {
    const number = this.queue.shift();
    if (!this.song || number === undefined) return;
    remember(number);
    this.song.src = `/sector10/${number}.mp3`;
    this.song.volume = this.volume;
    playSong(this.song);
    // A song can end just as the game is paused.
    if (this.held) this.song.pause();
  }
}
