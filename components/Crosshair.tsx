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
  brackets = false,
}: CrosshairStyle & { gap: number; brackets?: boolean }) {
  // A shotgun frames its spread with four corners round a small square.
  if (brackets)
    return (
      <div
        className="crosshair brackets"
        style={{
          color: colour,
          ["--corner" as string]: `${13 * size}px`,
          ["--reach" as string]: `${Math.min(Math.max(gap * 0.55, 18), 55)}px`,
        }}
      >
        {["top-left", "top-right", "bottom-right", "bottom-left"].map(
          (corner) => (
            <svg key={corner} className={corner} viewBox="0 0 20 20">
              <path d="M1 19V8L8 1H19V5H10L5 10V19Z" />
            </svg>
          ),
        )}
        <b />
      </div>
    );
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
