import { faArrowUp, faWind } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { HudState } from "@/game/config";
import { keyName, type Bindings } from "@/game/controls";
import { formatNumber } from "@/game/format";
import type { Alert, SniperHud as Sniper } from "@/game/sniper/types";
import SniperScope from "./SniperScope";

const STATUS: Record<Alert, string> = {
  unaware: "UNDETECTED",
  suspicious: "SUSPICIOUS",
  searching: "SEARCHING",
  detected: "SPOTTED",
};

const windForce = (speed: number) =>
  speed < 2 ? "light" : speed < 5 ? "moderate" : "strong";

const mils = (value: number, plus: string, minus: string) =>
  `${value >= 0 ? plus : minus} ${Math.abs(value).toFixed(1)}`;

export default function SniperHud({
  hud,
  sniper,
  showFps,
  bindings,
}: {
  hud: HudState;
  sniper: Sniper;
  showFps: boolean;
  bindings: Bindings;
}) {
  const clock = `${String(Math.floor(hud.elapsed / 60)).padStart(2, "0")}:${String(Math.floor(hud.elapsed % 60)).padStart(2, "0")}`;

  return (
    <div className="hud">
      {hud.ads && sniper.arms === "sniper" && <SniperScope sniper={sniper} />}
      {/* The assault rifle fired without its sights. */}
      {!hud.ads && sniper.arms === "ar" && <div className="sniper-dot" />}
      {showFps && hud.fps > 0 && <div className="fps">{hud.fps} FPS</div>}

      {hud.damage.id > 0 && (
        <div key={`d${hud.damage.id}`} className="damage">
          <div
            className="damage-arc"
            style={{ transform: `rotate(${hud.damage.angle}rad)` }}
          />
        </div>
      )}
      {hud.announce.id > 0 && (
        <div key={`a${hud.announce.id}`} className="announce">
          <strong>{hud.announce.title}</strong>
          <span>{hud.announce.detail}</span>
        </div>
      )}
      {hud.feed.id > 0 && (
        <div key={`f${hud.feed.id}`} className="feed">
          {hud.feed.text}
        </div>
      )}

      <div className={`sniper-alert ${sniper.status}`}>
        <strong>{STATUS[sniper.status]}</strong>
        <div>
          <i style={{ width: `${sniper.awareness * 100}%` }} />
        </div>
        {sniper.calling > 0 && (
          <span>RADIO CALL IN {sniper.calling.toFixed(1)}s</span>
        )}
      </div>

      <div className="sniper-card sniper-mission">
        <p>
          GOONS <b>{sniper.goons}</b>
        </p>
        <p>
          CIVILIANS <b>{sniper.civilians}</b>
        </p>
        {sniper.civiliansHit > 0 && (
          <p className="bad">CIVILIANS HIT {sniper.civiliansHit}</p>
        )}
        <p>
          SCORE <b>{formatNumber(hud.score)}</b>
        </p>
        <p>{clock}</p>
      </div>

      <div className="sniper-card sniper-wind">
        <FontAwesomeIcon icon={faWind} />
        {/* Points the way the wind is blowing, as seen from above. */}
        <FontAwesomeIcon
          icon={faArrowUp}
          style={{ transform: `rotate(${sniper.wind.angle}rad)` }}
        />
        <b>
          {sniper.wind.exact
            ? `${sniper.wind.speed.toFixed(1)} m/s`
            : windForce(sniper.wind.speed)}
        </b>
      </div>

      <div className="sniper-card sniper-weather">
        <p>
          {sniper.weather.celsius} °C · {sniper.weather.hectopascals} hPa ·{" "}
          {sniper.weather.humidity}% RH
        </p>
        <p>
          AIR {sniper.weather.density.toFixed(3)} kg/m³ · SOUND{" "}
          {sniper.weather.speedOfSound} m/s
        </p>
        <p>
          LAT {Math.abs(sniper.weather.latitude)}°
          {sniper.weather.latitude < 0 ? "S" : "N"} · MUZZLE{" "}
          {sniper.weather.muzzle} m/s
        </p>
        <p>
          STABILITY {sniper.weather.stability.toFixed(2)} · Re{" "}
          {(sniper.weather.reynolds / 1000).toFixed(0)}k
        </p>
      </div>

      {sniper.shot && (
        <div className="sniper-card sniper-shot">
          <p>
            LAST SHOT <b>{sniper.shot.distance} m</b> in{" "}
            {sniper.shot.time.toFixed(2)} s
            {sniper.shot.deflected && " · through cover"}
          </p>
          <p>
            {sniper.shot.speed} m/s · Mach {sniper.shot.mach.toFixed(2)} ·{" "}
            {sniper.shot.energy} J
          </p>
          <p>
            MOMENTUM {sniper.shot.momentum.toFixed(1)} N·s · SPIN{" "}
            {sniper.shot.spin} rev/s
          </p>
          <p>
            DROP {sniper.shot.drop.toFixed(2)} m · DRIFT{" "}
            {Math.abs(sniper.shot.drift).toFixed(2)} m{" "}
            {sniper.shot.drift < 0 ? "left" : "right"}
          </p>
        </div>
      )}

      <div className="sniper-card sniper-scope-data">
        {sniper.arms === "sniper" ? (
          <>
            <p>
              ZOOM <b>{sniper.zoom.toFixed(1)}×</b>
            </p>
            <p>
              ZERO <b>{sniper.zero} m</b>
            </p>
            <p>
              FOCUS{" "}
              <b>{sniper.focus === null ? "AUTO" : `${sniper.focus} m`}</b>
            </p>
          </>
        ) : (
          <>
            <p>
              ZERO <b>{sniper.zero} m</b>
            </p>
            <p>
              BARREL <b>{sniper.barrel} °C</b> +{sniper.growth.toFixed(2)} mm
            </p>
            <p>
              SPREAD σ{" "}
              <b>
                {sniper.spread === null
                  ? "—"
                  : `${sniper.spread.toFixed(1)} mil`}
              </b>
            </p>
          </>
        )}
        {hud.ads && (
          <p>
            RANGE <b>{sniper.range === null ? "—" : `${sniper.range} m`}</b>
          </p>
        )}
        {sniper.hold && (
          <p className="hold">
            HOLD <b>{mils(sniper.hold.up, "UP", "DOWN")}</b>{" "}
            <b>{mils(sniper.hold.right, "RIGHT", "LEFT")}</b> mil
          </p>
        )}
      </div>

      <div className="sniper-card sniper-body">
        <p>
          HEALTH <b>{hud.health}</b>
        </p>
        <p>
          HEART <b>{sniper.heart}</b> bpm
        </p>
        <p>
          {sniper.winded
            ? "OUT OF BREATH"
            : sniper.holding
              ? "HOLDING BREATH"
              : "BREATH"}
        </p>
        {/* The chest rising and falling: the lull after a breath out is the time to fire. */}
        <div className="sniper-breath lungs">
          <i style={{ width: `${sniper.lungs * 100}%` }} />
        </div>
        <div
          className={sniper.winded ? "sniper-breath winded" : "sniper-breath"}
        >
          <i style={{ width: `${sniper.breath * 100}%` }} />
        </div>
        {hud.ads && (
          <p className="prompt">
            Hold <kbd>{keyName(bindings.sprint)}</kbd> to steady
          </p>
        )}
      </div>

      <div className="sniper-card sniper-ammo">
        <p>{sniper.ammoName}</p>
        <p>
          <strong>{hud.ammo}</strong> / {hud.mag} · {hud.reserve}
        </p>
        {hud.reloading && <p className="reloading">RELOADING…</p>}
        {!hud.reloading && hud.ammo === 0 && (
          <p className="prompt">
            <kbd>{keyName(bindings.reload)}</kbd> to reload
          </p>
        )}
      </div>
    </div>
  );
}
