/** Solid 24×24 icons, drawn here so no icon package is needed. */
const ICONS = {
  move: "M12 1l4 5h-3v5h5V8l5 4-5 4v-3h-5v5h3l-4 5-4-5h3v-5H6v3l-5-4 5-4v3h5V6H8z",
  sprint: "M13 1L3 14h7l-2 9 12-14h-8z",
  walk: "M13 2a2.2 2.2 0 110 4.4A2.2 2.2 0 0113 2zM10 7.5l4 .5 2 4 3 1.5-1 2-4-2-1-2-1 4 3 3 .5 5h-2.5l-.5-4-4-3.500-1 4-3 4-2-1.500 3-4 1.500-7-2 1v3H4v-4.500z",
  crouch: "M3 5l9 7 9-7v5l-9 7-9-7zM3 19h18v3H3z",
  jump: "M12 2l8 9h-5v7H9v-7H4zM5 20h14v2.500H5z",
  lean: "M7 6l-6 6 6 6v-4h10v4l6-6-6-6v4H7z",
  fire: "M11 1h2v3.100a8 8 0 016.900 6.900H23v2h-3.100a8 8 0 01-6.900 6.900V23h-2v-3.100A8 8 0 014.100 13H1v-2h3.100A8 8 0 0111 4.100zM12 6a6 6 0 100 12 6 6 0 000-12zm0 3.500a2.500 2.500 0 110 5 2.500 2.500 0 010-5z",
  aim: "M12 5c5 0 9.500 3.500 11 7-1.500 3.500-6 7-11 7S2.500 15.500 1 12c1.500-3.500 6-7 11-7zm0 2.500a4.500 4.500 0 100 9 4.500 4.500 0 000-9zm0 2.500a2 2 0 110 4 2 2 0 010-4z",
  reload:
    "M12 3a9 9 0 017 3.300V3h3v9h-9V9h4.500A6 6 0 1018 13h3a9 9 0 11-9-10z",
  melee:
    "M20 2h2v2L11 16l-3-3zM6 13l5 5-1.500 1.500-1.500-1.500-3 3.500L2.500 19 6 16l-1.500-1.500z",
  grenade: "M9 2h7l4 6-2 1-3-4h-1v3h-4V5H9zm3 6a7 7 0 110 14 7 7 0 010-14z",
  switch: "M7 3l6 5H9v5H5V8H1zm10 18l-6-5h4v-5h4v5h4z",
  last: "M9 4L2 10l7 6v-4h6a3 3 0 010 6h-4v3h4a6 6 0 000-12H9z",
  restart: "M5 4h3v7l11-7v16L8 13v7H5z",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
} as const;

type Control = [icon: keyof typeof ICONS, label: string, keys: string[]];

const GROUPS: [title: string, controls: Control[]][] = [
  [
    "Movement",
    [
      ["move", "Move", ["W", "A", "S", "D"]],
      ["sprint", "Sprint", ["Shift"]],
      ["walk", "Walk quietly", ["Ctrl"]],
      ["crouch", "Crouch · slide · roll", ["C"]],
      ["jump", "Jump · vault · climb", ["Space"]],
      ["lean", "Lean", ["Q", "E"]],
    ],
  ],
  [
    "Combat",
    [
      ["fire", "Fire", ["Left click"]],
      ["aim", "Aim", ["Right click"]],
      ["reload", "Reload", ["R"]],
      ["melee", "Melee", ["V"]],
      ["grenade", "Grenade", ["G"]],
    ],
  ],
  [
    "Weapons & game",
    [
      ["switch", "Switch weapon", ["1–6", "Wheel"]],
      ["last", "Last weapon", ["X"]],
      ["restart", "Restart", ["Y"]],
      ["pause", "Pause", ["Esc"]],
    ],
  ],
];

export default function Controls() {
  return (
    <div className="controls">
      {GROUPS.map(([title, controls]) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul>
            {controls.map(([icon, label, keys]) => (
              <li key={label}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path fillRule="evenodd" d={ICONS[icon]} />
                </svg>
                <span>{label}</span>
                <span className="keys">
                  {keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
