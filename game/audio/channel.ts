/**
 * The one place music plays from. It is kept on the window, so that even a game
 * left behind by a hot reload cannot go on playing under the new one.
 */
const shared = globalThis as { ghostlineSong?: HTMLAudioElement | null };

/** Starts a song, silencing whatever else was playing. */
export function playSong(song: HTMLAudioElement) {
  if (shared.ghostlineSong !== song) stopSong(shared.ghostlineSong);
  shared.ghostlineSong = song;
  console.info(`[music] playing ${new URL(song.src).pathname}`);
  void song.play().catch((error: Error) => {
    // Phones only start a song from a tap, so it begins with the next one.
    if (error.name !== "NotAllowedError") return;
    window.addEventListener("touchend", () => resumeSong(song), { once: true });
  });
}

/** Carries on after a pause, unless another song has taken over since. */
export function resumeSong(song: HTMLAudioElement) {
  // Playing a finished song would start it over.
  if (shared.ghostlineSong === song && !song.ended)
    void song.play().catch(() => {});
}

/** Stops a song for good: it lets go of its file, so it cannot start again. */
export function stopSong(song: HTMLAudioElement | null | undefined) {
  if (!song) return;
  song.pause();
  song.removeAttribute("src");
  song.load();
  if (shared.ghostlineSong === song) shared.ghostlineSong = null;
}
