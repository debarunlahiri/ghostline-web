/**
 * A finished run, as carried in a share link. Anyone can write their own link,
 * so everything is clamped or checked before it is shown.
 */
export interface Result {
  score: number;
  kills: number;
  accuracy: number;
  headshots: number;
  time: string;
}

export function readResult(
  get: (key: string) => string | null | undefined,
): Result {
  const number = (key: string, most: number) =>
    Math.min(most, Math.max(0, Math.round(Number(get(key)) || 0)));
  const seconds = number("t", 359999);
  return {
    score: number("s", 99999999),
    kills: number("k", 999999),
    accuracy: number("a", 100),
    headshots: number("h", 100),
    time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
  };
}
