/** Marks along each arm of the reticle, out from the middle. */
const MARKS = [4, 7, 10, 13];
/**
 * Holdover ticks below the middle, for bullet drop at about 40, 60 and 80 m:
 * depth and half width. They match the sniper's speed and the bullets' gravity.
 */
const DROPS = [
  [1.6, 1.4],
  [2.4, 1],
  [3.2, 0.7],
];

/**
 * The view down a sniper scope. It is drawn in a box 100 units across, fitted to
 * the shorter side of the screen, so a unit is 1vmin.
 */
export default function Scope() {
  return (
    <svg className="scope" viewBox="-50 -50 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="scope-lens">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="0.9" stopColor="#000" stopOpacity="0.3" />
          <stop offset="1" stopColor="#000" stopOpacity="0.85" />
        </radialGradient>
      </defs>
      <circle r="40" fill="url(#scope-lens)" />
      {/* Everything outside the eyepiece. */}
      <path
        fill="#000"
        fillRule="evenodd"
        d="M-500-500H500V500H-500zM-40 0a40 40 0 1 0 80 0a40 40 0 1 0-80 0z"
      />
      {/* The barrel of the scope, and the light caught on its edge. */}
      <circle r="41" fill="none" stroke="#15171c" strokeWidth="2.6" />
      <circle r="39.7" fill="none" stroke="#5c6473" strokeWidth="0.25" />
      <circle r="42.4" fill="none" stroke="#2b2f38" strokeWidth="0.3" />

      {/* Heavy posts from the edge, fine lines into the middle. */}
      <path stroke="#05070a" strokeWidth="0.9" d="M-40 0H-18M18 0H40M0 40V29" />
      <path
        stroke="#05070a"
        strokeWidth="0.16"
        d="M-18 0H-1.4M1.4 0H18M0-40V-1.4M0 1.4V29"
      />
      {MARKS.map((at) => (
        <g key={at} fill="#05070a">
          <circle cx={-at} r="0.35" />
          <circle cx={at} r="0.35" />
          <circle cy={-at} r="0.35" />
          <circle cy={at} r="0.35" />
        </g>
      ))}
      {DROPS.map(([y, half]) => (
        <path
          key={y}
          stroke="#05070a"
          strokeWidth="0.2"
          d={`M${-half} ${y}H${half}`}
        />
      ))}
      <circle r="0.28" fill="#ff3b30" />
    </svg>
  );
}
