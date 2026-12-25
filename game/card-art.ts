/**
 * The lights and fireworks on a 1200 x 630 result card, worked out once so the
 * card drawn in the browser and the one served for links look the same.
 */

/** Spotlights from above: where each starts, where it lands, and its colour. */
const LAMPS = [
  { top: 300, foot: 120, colour: "#ff46c8" },
  { top: 640, foot: 760, colour: "#4d78ff" },
  { top: 1010, foot: 860, colour: "#ffc53d" },
];
/** Drawn one over another, wide to narrow, so the edges come out soft. */
export const BEAMS = LAMPS.flatMap(({ top, foot, colour }) =>
  [190, 135, 85, 42].map((half) => ({
    colour,
    points: [
      [top - 6, -20],
      [top + 6, -20],
      [foot + half, 630],
      [foot - half, 630],
    ] as [number, number][],
  })),
);
/** How solid each layer is where it leaves the lamp. */
export const BEAM_ALPHA = 0.085;

/** Kept to the top, clear of the words and the ring. */
const BURSTS = [
  { x: 545, y: 92, size: 74, colour: "#ff5ad2" },
  { x: 790, y: 72, size: 52, colour: "#59e6ff" },
  { x: 1085, y: 92, size: 82, colour: "#ffd04d" },
  { x: 1160, y: 250, size: 40, colour: "#ff7a59" },
];

export const FIREWORKS = BURSTS.map(({ x, y, size, colour }, burst) => {
  const rays = 22;
  const lines: { from: [number, number]; to: [number, number] }[] = [];
  const dots: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < rays; i++) {
    const angle = (i / rays) * Math.PI * 2 + burst;
    // Long and short rays by turns, a little uneven.
    const reach = size * (i % 2 ? 0.66 : 1) * (0.9 + ((i * 7) % 5) / 25);
    const at = (r: number): [number, number] => [
      Math.round(x + Math.cos(angle) * r),
      Math.round(y + Math.sin(angle) * r),
    ];
    lines.push({ from: at(reach * 0.34), to: at(reach * 0.86) });
    const [dotX, dotY] = at(reach);
    dots.push({ x: dotX, y: dotY, r: i % 2 ? 2 : 3.5 });
  }
  return { colour, lines, dots };
});
