import { ImageResponse } from "next/og";
import { BEAM_ALPHA, BEAMS, FIREWORKS } from "@/game/card-art";
import { formatNumber } from "@/game/format";
import { readResult } from "../result";

/** The picture a shared link shows on social media. */
export function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const result = readResult((key) => query.get(key));
  const columns = [
    ["KILLS", formatNumber(result.kills)],
    ["ACCURACY", `${result.accuracy}%`],
    ["HEADSHOTS", `${result.headshots}%`],
    ["TIME", result.time],
  ];
  const score = formatNumber(result.score);
  // One arc for each sector, every one of them lit.
  const arcs = Array.from({ length: 10 }, (_, i) => {
    const from = -Math.PI / 2 + (i / 10) * Math.PI * 2 + 0.05;
    const point = (angle: number) =>
      `${137 + Math.cos(angle) * 128} ${137 + Math.sin(angle) * 128}`;
    return (
      <path
        key={i}
        d={`M ${point(from)} A 128 128 0 0 1 ${point(from + Math.PI / 5 - 0.1)}`}
        stroke={`hsl(${185 + i * 13}, 90%, 64%)`}
        strokeWidth={18}
        fill="none"
      />
    );
  });
  const at = (left: number, top: number) => ({
    position: "absolute" as const,
    left,
    top,
    display: "flex",
  });
  const muted = "#9497b5";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          color: "#fff",
          backgroundColor: "#0c0d15",
          backgroundImage:
            "radial-gradient(circle at 84% 14%, rgba(150,70,255,0.3), rgba(150,70,255,0) 52%), radial-gradient(circle at 5% 100%, rgba(40,190,220,0.3), rgba(40,190,220,0) 47%)",
        }}
      >
        <div style={at(0, 0)}>
          <svg width="1200" height="630" viewBox="0 0 1200 630">
            <defs>
              {BEAMS.map(({ colour }, i) => (
                <linearGradient key={i} id={`beam${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={colour} stopOpacity={BEAM_ALPHA} />
                  <stop offset="1" stopColor={colour} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            {BEAMS.map(({ points }, i) => (
              <path
                key={i}
                d={`M ${points.map((point) => point.join(" ")).join(" L ")} Z`}
                fill={`url(#beam${i})`}
              />
            ))}
            {FIREWORKS.map(({ colour, lines, dots }) => (
              <g key={colour}>
                {lines.map(({ from, to }, i) => (
                  <path
                    key={i}
                    d={`M ${from.join(" ")} L ${to.join(" ")}`}
                    stroke={colour}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                ))}
                {dots.map(({ x, y, r }, i) => (
                  <circle key={i} cx={x} cy={y} r={r} fill={colour} />
                ))}
              </g>
            ))}
          </svg>
        </div>
        <div style={{ ...at(72, 62), fontSize: 30, letterSpacing: 12 }}>
          GHOSTLINE
        </div>
        <div
          style={{
            ...at(72, 160),
            fontSize: 28,
            letterSpacing: 6,
            color: "#ffd04d",
          }}
        >
          ALL SECTORS CLEARED
        </div>
        <div
          style={{
            ...at(66, 200),
            // The score shrinks rather than run into the ring.
            fontSize: Math.min(190, 1250 / score.length),
            letterSpacing: -4,
          }}
        >
          {score}
        </div>
        <div
          style={{ ...at(72, 396), fontSize: 24, letterSpacing: 8, color: muted }}
        >
          POINTS
        </div>
        <div style={at(833, 153)}>
          <svg width="274" height="274" viewBox="0 0 274 274">
            {arcs}
          </svg>
        </div>
        <div
          style={{
            ...at(833, 234),
            width: 274,
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ fontSize: 68 }}>10/10</div>
          <div style={{ fontSize: 18, letterSpacing: 5, color: muted }}>
            SECTORS
          </div>
        </div>
        <div
          style={{
            ...at(72, 466),
            width: 1056,
            height: 2,
            background: "rgba(255,255,255,0.14)",
          }}
        />
        {columns.map(([label, value], i) => (
          <div
            key={label}
            style={{ ...at(72 + i * 282, 494), flexDirection: "column" }}
          >
            <div style={{ fontSize: 18, letterSpacing: 4, color: muted }}>
              {label}
            </div>
            <div style={{ fontSize: 52 }}>{value}</div>
          </div>
        ))}
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
