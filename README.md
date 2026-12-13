# Ghostline

A first-person aim trainer built with Next.js (App Router), React and three.js.
All art is procedural geometry and all sound is synthesised, so there are no
asset files.

## Run

Needs Node 20.9 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Use a desktop browser with a mouse and keyboard.

## Play

Walk through the green ring to start a round (1, 2, 3 or 5 minutes; 3 by
default). Targets roam, hunt you down and shoot back. Health returns after 4 seconds without
being hit.

Bullets have travel time, drop and range falloff. You are most accurate standing
still, so counter-strafe before firing.

| Key | Weapon | Notes |
| --- | --- | --- |
| 1 | Assault rifle | Climbs, drifts right, then back left |
| 2 | SMG | Fast and mobile, weak at range |
| 3 | Pump shotgun | Deadly up close; a shot interrupts reloading |
| 4 | Bolt sniper | One body shot kills; only accurate scoped |
| 5 | Sidearm | Quick to aim, semi-automatic |

| Input | Action |
| --- | --- |
| WASD | Move |
| Shift (hold, moving forward) | Sprint |
| Ctrl (hold) | Walk slowly and silently |
| C / Space | Crouch / jump |
| C while sprinting | Slide |
| C or Shift while sliding | Slide cancel, then sprint again |
| Space while sliding | Slide jump |
| Q / E (hold) | Lean left / right |
| Left / right click | Fire / aim down sight |
| R | Reload |
| 1-5 or wheel / X | Switch weapon / last weapon |
| Y | Quick restart |
| Esc, then F or click | Pause, resume |

## Layout

| Path | Contents |
| --- | --- |
| `game/Game.ts` | Loop, input, shooting, scoring |
| `game/ballistics.ts` | Bullet flight and damage falloff |
| `game/level.ts` | Arena geometry, collision boxes, spawn points |
| `game/player.ts` | Movement and collision |
| `game/bots.ts` | Targets and their behaviour |
| `game/arsenal.ts` | Weapon stats |
| `game/weapon.ts` | First-person weapon models |
| `game/config.ts` | Difficulty, damage, timing and star thresholds |
| `components/` | HUD and menus |
