export interface CrosshairStyle {
  colour: string;
  /** Length of the lines, as a multiple of the standard 7 px. */
  size: number;
  dot: boolean;
}

export default function Crosshair({
  colour,
  size,
  dot,
  gap,
}: CrosshairStyle & { gap: number }) {
  return (
    <div
      className="crosshair"
      style={{ color: colour, ["--length" as string]: `${7 * size}px` }}
    >
      {["top", "right", "bottom", "left"].map((side) => (
        <i
          key={side}
          className={side}
          style={{ ["--gap" as string]: `${gap}px` }}
        />
      ))}
      {dot && <b />}
    </div>
  );
}
