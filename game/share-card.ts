import { BEAM_ALPHA, BEAMS, FIREWORKS } from "./card-art";
import { formatNumber } from "./format";

export interface CardStats {
  score: number;
  kills: number;
  accuracy: number;
  headshots: number;
  time: string;
  /** The time again in seconds, for the share link. */
  seconds: number;
}

const WIDTH = 1200;
const HEIGHT = 630;
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Draws a finished run as a picture, sized for social media previews. */
export function shareCard(stats: CardStats): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d")!;

  context.fillStyle = "#0c0d15";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  // Two soft glows, for colour without anything behind the words.
  [
    [1010, 90, 620, "150,70,255"],
    [60, 640, 560, "40,190,220"],
  ].forEach(([x, y, radius, rgb]) => {
    const glow = context.createRadialGradient(
      Number(x),
      Number(y),
      0,
      Number(x),
      Number(y),
      Number(radius),
    );
    glow.addColorStop(0, `rgba(${rgb},0.3)`);
    glow.addColorStop(1, `rgba(${rgb},0)`);
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  });

  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    colour = "#fff",
    weight = 800,
    spacing = 0,
  ) => {
    context.font = `${weight} ${size}px ${FONT}`;
    context.letterSpacing = `${spacing}px`;
    context.fillStyle = colour;
    context.fillText(text, x, y);
  };

  // Spotlights and fireworks go down first, under all the words.
  context.globalCompositeOperation = "lighter";
  for (const { colour, points } of BEAMS) {
    const fall = context.createLinearGradient(0, 0, 0, HEIGHT);
    const solid = Math.round(BEAM_ALPHA * 255).toString(16).padStart(2, "0");
    fall.addColorStop(0, colour + solid);
    fall.addColorStop(1, `${colour}00`);
    context.fillStyle = fall;
    context.beginPath();
    points.forEach(([x, y]) => context.lineTo(x, y));
    context.fill();
  }
  context.lineCap = "round";
  context.lineWidth = 2.5;
  for (const { colour, lines, dots } of FIREWORKS) {
    context.strokeStyle = context.fillStyle = colour;
    context.shadowColor = colour;
    context.shadowBlur = 12;
    for (const { from, to } of lines) {
      context.beginPath();
      context.moveTo(...from);
      context.lineTo(...to);
      context.stroke();
    }
    for (const { x, y, r } of dots) {
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.shadowBlur = 0;
  context.lineCap = "butt";
  context.globalCompositeOperation = "source-over";

  write("GHOSTLINE", 72, 92, 30, "#fff", 800, 12);
  write("ALL SECTORS CLEARED", 72, 188, 28, "#ffd04d", 800, 6);
  // The score shrinks rather than run into the ring.
  const score = formatNumber(stats.score);
  context.font = `800 190px ${FONT}`;
  context.letterSpacing = "-4px";
  const size = Math.min(190, (190 * 700) / context.measureText(score).width);
  write(score, 66, 358, size, "#fff", 800, -4);
  write("POINTS", 72, 418, 24, "#9497b5", 700, 8);

  // One arc for each sector, every one of them lit.
  for (let i = 0; i < 10; i++) {
    const from = -Math.PI / 2 + (i / 10) * Math.PI * 2 + 0.05;
    const hue = 185 + i * 13;
    context.strokeStyle = `hsl(${hue}, 90%, 64%)`;
    context.lineWidth = 18;
    context.beginPath();
    context.arc(970, 290, 128, from, from + Math.PI / 5 - 0.1);
    context.stroke();
  }
  context.textAlign = "center";
  write("10/10", 970, 302, 68);
  write("SECTORS", 974, 340, 18, "#9497b5", 700, 5);
  context.textAlign = "left";

  context.fillStyle = "rgba(255,255,255,0.14)";
  context.fillRect(72, 466, 1056, 2);
  const columns: [string, string][] = [
    ["KILLS", formatNumber(stats.kills)],
    ["ACCURACY", `${stats.accuracy}%`],
    ["HEADSHOTS", `${stats.headshots}%`],
    ["TIME", stats.time],
  ];
  columns.forEach(([label, value], i) => {
    const x = 72 + i * 282;
    write(label, x, 514, 18, "#9497b5", 700, 4);
    write(value, x, 574, 52);
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No image"))),
      "image/png",
    ),
  );
}
