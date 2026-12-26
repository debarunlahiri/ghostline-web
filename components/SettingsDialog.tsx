import {
  faArrowPointer,
  faArrowsUpDown,
  faArrowsRotate,
  faBed,
  faBullseye,
  faChartLine,
  faCircleDot,
  faCloudSun,
  faComputerMouse,
  faCrosshairs,
  faDisplay,
  faExpand,
  faGaugeHigh,
  faKeyboard,
  faLightbulb,
  faMusic,
  faPalette,
  faRotateLeft,
  faRuler,
  faSliders,
  faSun,
  faVolumeHigh,
  faWandMagicSparkles,
  faXmark,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import {
  BRIGHTNESS_RANGE,
  DEFAULT_SETTINGS,
  EFFECTS,
  FOV_RANGE,
  QUALITY,
  type Settings,
} from "@/game/config";
import Controls from "./Controls";
import Crosshair from "./Crosshair";
import { useTouch } from "./useTouch";

const TABS = {
  graphics: {
    icon: faSliders,
    label: "Graphics",
    blurb: "Picture quality. Turn things down if the game stutters.",
    keys: ["quality", "shadows", "glow", "effects"],
  },
  display: {
    icon: faDisplay,
    label: "Display",
    blurb: "How much you see, and how bright it is.",
    keys: ["fov", "brightness", "showFps"],
  },
  mouse: {
    icon: faComputerMouse,
    label: "Mouse",
    blurb: "How the view follows your mouse.",
    keys: ["sensitivity", "aimSensitivity", "invertY"],
  },
  controls: {
    icon: faKeyboard,
    label: "Controls",
    blurb: "Keys and mouse buttons.",
    // The list has its own reset button.
    keys: [],
  },
  crosshair: {
    icon: faCrosshairs,
    label: "Crosshair",
    blurb: "The mark in the middle of the screen.",
    keys: ["crosshair", "crosshairSize", "crosshairDot"],
  },
  audio: {
    icon: faVolumeHigh,
    label: "Audio",
    blurb: "Sound effects and music.",
    keys: ["volume", "musicVolume"],
  },
} as const satisfies Record<
  string,
  {
    icon: IconDefinition;
    label: string;
    blurb: string;
    keys: readonly (keyof Settings)[];
  }
>;

type Tab = keyof typeof TABS;

const SWATCHES = ["#5dffb0", "#ffffff", "#39e6d8", "#ffd23f", "#ff5ac8"];

const percent = (value: number) => `${Math.round(value * 100)}%`;

function Field({
  icon,
  label,
  hint,
  children,
}: {
  icon: IconDefinition;
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <div className="field-name">
        <FontAwesomeIcon icon={icon} fixedWidth />
        <div>
          <span>{label}</span>
          <small>{hint}</small>
        </div>
      </div>
      {children}
    </div>
  );
}

/** A row of buttons, one of which is picked. */
function Choice<T extends string | boolean>({
  options,
  value,
  onChange,
}: {
  options: [value: T, label: string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map(([option, label]) => (
        <button
          key={label}
          className={value === option ? "selected" : ""}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const ON_OFF: [boolean, string][] = [
  [false, "Off"],
  [true, "On"],
];

function Slider({
  label,
  min,
  max,
  step,
  value,
  format,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="slider">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{format(value)}</output>
    </div>
  );
}

/**
 * Everything that is not about the next match, one tab at a time. A native
 * modal dialog, so Esc closes it and focus stays inside.
 */
export default function SettingsDialog({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("graphics");
  const touch = useTouch();
  const { keys } = TABS[tab];
  /** On a phone, the mouse tab is about looking and there are no keys. */
  const labelOf = (key: Tab) =>
    touch && key === "mouse" ? "Look" : TABS[key].label;
  const label = labelOf(tab);
  const blurb = !touch
    ? TABS[tab].blurb
    : tab === "mouse"
      ? "How the view follows your finger."
      : tab === "controls"
        ? "How the game handles for you."
        : TABS[tab].blurb;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });

  const reset = () =>
    onChange({
      ...settings,
      ...Object.fromEntries(keys.map((key) => [key, DEFAULT_SETTINGS[key]])),
    });

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label="Settings"
      onClose={onClose}
      onClick={(event) => {
        // Keeps the pause screen underneath from resuming.
        event.stopPropagation();
        // Only the backdrop reports the dialog itself as the target.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="dialog-body">
        <aside>
          <h2>Settings</h2>
          <nav>
            {(Object.keys(TABS) as Tab[]).map((key) => (
              <button
                key={key}
                className={tab === key ? "selected" : ""}
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                <FontAwesomeIcon icon={TABS[key].icon} fixedWidth />
                {labelOf(key)}
              </button>
            ))}
          </nav>
        </aside>
        <section>
          <header>
            <div>
              <h3>{label}</h3>
              <p>{blurb}</p>
            </div>
            <button onClick={onClose}>
              <FontAwesomeIcon icon={faXmark} /> Close
            </button>
          </header>

          {/* Keyed, so that each tab starts scrolled to the top. */}
          <div key={tab} className="dialog-content">
            {tab === "graphics" && (
              <>
                <Field
                  icon={faGaugeHigh}
                  label="Quality"
                  hint="Auto holds a smooth frame rate"
                >
                  <Choice
                    options={(
                      Object.keys(QUALITY) as Settings["quality"][]
                    ).map((key) => [key, QUALITY[key].label])}
                    value={settings.quality}
                    onChange={(value) => set("quality", value)}
                  />
                </Field>
                <Field icon={faCloudSun} label="Shadows" hint="Cast by the sun">
                  <Choice
                    options={ON_OFF}
                    value={settings.shadows}
                    onChange={(value) => set("shadows", value)}
                  />
                </Field>
                <Field
                  icon={faLightbulb}
                  label="Glow"
                  hint="Bloom on lit strips and flashes"
                >
                  <Choice
                    options={ON_OFF}
                    value={settings.glow}
                    onChange={(value) => set("glow", value)}
                  />
                </Field>
                <Field
                  icon={faWandMagicSparkles}
                  label="Effects"
                  hint="Sparks, dust and bullet holes"
                >
                  <Choice
                    options={(
                      Object.keys(EFFECTS) as Settings["effects"][]
                    ).map((key) => [key, EFFECTS[key].label])}
                    value={settings.effects}
                    onChange={(value) => set("effects", value)}
                  />
                </Field>
              </>
            )}

            {tab === "display" && (
              <>
                <Field
                  icon={faExpand}
                  label="Field of view"
                  hint="Higher shows more"
                >
                  <Slider
                    label="Field of view"
                    {...FOV_RANGE}
                    step={1}
                    value={settings.fov}
                    format={(value) => `${value}°`}
                    onChange={(value) => set("fov", value)}
                  />
                </Field>
                <Field
                  icon={faSun}
                  label="Brightness"
                  hint="Lightens dark corners"
                >
                  <Slider
                    label="Brightness"
                    {...BRIGHTNESS_RANGE}
                    step={0.05}
                    value={settings.brightness}
                    format={percent}
                    onChange={(value) => set("brightness", value)}
                  />
                </Field>
                <Field
                  icon={faChartLine}
                  label="FPS counter"
                  hint="Top left during a round"
                >
                  <Choice
                    options={ON_OFF}
                    value={settings.showFps}
                    onChange={(value) => set("showFps", value)}
                  />
                </Field>
              </>
            )}

            {tab === "mouse" && (
              <>
                <Field
                  icon={faArrowPointer}
                  label="Sensitivity"
                  hint="How fast you turn"
                >
                  <Slider
                    label="Sensitivity"
                    min={0.2}
                    max={3}
                    step={0.05}
                    value={settings.sensitivity}
                    format={(value) => value.toFixed(2)}
                    onChange={(value) => set("sensitivity", value)}
                  />
                </Field>
                <Field
                  icon={faBullseye}
                  label="Aiming sensitivity"
                  hint="While aiming down sight"
                >
                  <Slider
                    label="Aiming sensitivity"
                    min={0.2}
                    max={2}
                    step={0.05}
                    value={settings.aimSensitivity}
                    format={percent}
                    onChange={(value) => set("aimSensitivity", value)}
                  />
                </Field>
                <Field
                  icon={faArrowsUpDown}
                  label="Invert vertical"
                  hint="Push forward to look down"
                >
                  <Choice
                    options={ON_OFF}
                    value={settings.invertY}
                    onChange={(value) => set("invertY", value)}
                  />
                </Field>
              </>
            )}

            {tab === "controls" && (
              <>
                <Field
                  icon={faArrowsRotate}
                  label="Auto reload"
                  hint="Reload when the magazine is empty"
                >
                  <Choice
                    options={ON_OFF}
                    value={settings.autoReload}
                    onChange={(value) => set("autoReload", value)}
                  />
                </Field>
                {!touch && (
                  <Field
                    icon={faBed}
                    label="Prone"
                    hint="Press once, or keep the key held"
                  >
                    <Choice
                      options={[
                        ["toggle", "Toggle"],
                        ["hold", "Hold"],
                      ]}
                      value={settings.proneMode}
                      onChange={(value) => set("proneMode", value)}
                    />
                  </Field>
                )}
                {!touch && (
                  <Controls
                    bindings={settings.bindings}
                    onChange={(value) => set("bindings", value)}
                  />
                )}
              </>
            )}

            {tab === "crosshair" && (
              <>
                <div className="preview">
                  <Crosshair
                    colour={settings.crosshair}
                    size={settings.crosshairSize}
                    dot={settings.crosshairDot}
                    gap={6}
                  />
                </div>
                <Field
                  icon={faPalette}
                  label="Colour"
                  hint="Pick a swatch or your own"
                >
                  <div className="swatches">
                    {SWATCHES.map((colour) => (
                      <button
                        key={colour}
                        aria-label={`Crosshair colour ${colour}`}
                        aria-pressed={settings.crosshair === colour}
                        style={{ background: colour }}
                        onClick={() => set("crosshair", colour)}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom crosshair colour"
                      value={settings.crosshair}
                      onChange={(event) =>
                        set("crosshair", event.target.value)
                      }
                    />
                  </div>
                </Field>
                <Field icon={faRuler} label="Size" hint="Length of the lines">
                  <Slider
                    label="Crosshair size"
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={settings.crosshairSize}
                    format={percent}
                    onChange={(value) => set("crosshairSize", value)}
                  />
                </Field>
                <Field
                  icon={faCircleDot}
                  label="Centre dot"
                  hint="A point in the middle"
                >
                  <Choice
                    options={ON_OFF}
                    value={settings.crosshairDot}
                    onChange={(value) => set("crosshairDot", value)}
                  />
                </Field>
              </>
            )}

            {tab === "audio" && (
              <>
                <Field
                  icon={faVolumeHigh}
                  label="Volume"
                  hint="Gunfire and other game sounds"
                >
                  <Slider
                    label="Volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.volume}
                    format={percent}
                    onChange={(value) => set("volume", value)}
                  />
                </Field>
                <Field
                  icon={faMusic}
                  label="Music volume"
                  hint="The sector 10 and finale songs"
                >
                  <Slider
                    label="Music volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    format={percent}
                    onChange={(value) => set("musicVolume", value)}
                  />
                </Field>
              </>
            )}
          </div>

          {keys.length > 0 && (
            <footer>
              <button onClick={reset}>
                <FontAwesomeIcon icon={faRotateLeft} /> Reset {label.toLowerCase()}
              </button>
            </footer>
          )}
        </section>
      </div>
    </dialog>
  );
}
