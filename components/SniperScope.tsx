import type { SniperHud } from "@/game/sniper/types";

/** Radius of the eyepiece; the drawing is 100 units across. */
const LENS = 40;

/**
 * The view down the variable scope. The reticle is in the first focal plane, as
 * on a real one: its marks grow with the zoom, so a mil is a mil at any power.
 */
export default function SniperScope({ sniper }: { sniper: SniperHud }) {
  const mil = sniper.milUnits;
  // Marks no closer together than the eye can tell apart.
  const step = [1, 2, 5, 10].find((n) => n * mil >= 1.5) ?? 20;
  const count = Math.floor((LENS - 3) / (step * mil));
  const marks = Array.from({ length: count }, (_, i) => (i + 1) * step);

  return (
    <>
      {sniper.blur > 0 && (
        <div
          className="focus-blur"
          style={{ backdropFilter: `blur(${sniper.blur.toFixed(1)}px)` }}
        />
      )}
      {sniper.holding && <div className="focus-calm" />}
      <svg className="scope" viewBox="-50 -50 100 100" aria-hidden="true">
        <path
          fill="#000"
          fillRule="evenodd"
          d="M-500-500H500V500H-500zM-40 0a40 40 0 1 0 80 0a40 40 0 1 0-80 0z"
        />
        <defs>
          {/* The dark that creeps in when the eye is off the lens's middle. */}
          <radialGradient id="eyebox">
            <stop offset="0.8" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="1" />
          </radialGradient>
          <clipPath id="eyepiece">
            <circle r={LENS} />
          </clipPath>
          <radialGradient id="glass">
            <stop offset="0.55" stopColor="#7fb8d8" stopOpacity="0.02" />
            <stop offset="0.93" stopColor="#3a2a5a" stopOpacity="0.14" />
            <stop offset="1" stopColor="#000" stopOpacity="0.8" />
          </radialGradient>
        </defs>
        <circle r={LENS} fill="url(#glass)" />
        <g clipPath="url(#eyepiece)">
          <path
            fill="url(#eyebox)"
            transform={`translate(${sniper.eyeX * 17} ${sniper.eyeY * 17})`}
            d="M-42 0a42 42 0 1 0 84 0a42 42 0 1 0-84 0z"
          />
          <path
            fill="#000"
            fillRule="evenodd"
            transform={`translate(${sniper.eyeX * 17} ${sniper.eyeY * 17})`}
            d="M-200-200H200V200H-200zM-42 0a42 42 0 1 0 84 0a42 42 0 1 0-84 0z"
          />
        </g>
        <circle r="41" fill="none" stroke="#15171c" strokeWidth="2.6" />
        <circle r="39.7" fill="none" stroke="#5c6473" strokeWidth="0.25" />
        {/* Fine where it matters, heavy at the edge to lead the eye in. */}
        <path
          stroke="#05070a"
          strokeWidth="0.14"
          d="M-40 0H-0.7M0.7 0H40M0-40V-0.7M0 0.7V40"
        />
        <path
          stroke="#05070a"
          strokeWidth="0.7"
          d="M-40 0H-24M24 0H40M0 24V40"
        />
        {marks.map((at, i) => {
          const d = at * mil;
          const long = i % 2 === 1;
          const size = long ? 1 : 0.55;
          return (
            <g key={at} stroke="#05070a" strokeWidth="0.16">
              <path d={`M${-d} ${-size}V${size}M${d} ${-size}V${size}`} />
              <path d={`M${-size} ${-d}H${size}M${-size} ${d}H${size}`} />
              {long && (
                <g stroke="none" fill="#05070a" fontSize="1.7">
                  <text x="1.5" y={d + 0.6}>
                    {at}
                  </text>
                  <text x={-d} y="-1.5" textAnchor="middle">
                    {at}
                  </text>
                  <text x={d} y="-1.5" textAnchor="middle">
                    {at}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        <circle r="0.18" fill="#ff3b30" />
      </svg>
    </>
  );
}
