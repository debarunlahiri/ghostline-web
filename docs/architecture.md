# Architecture

[Back to the README](../README.md)

## Overview

React draws the menus and HUD as ordinary DOM elements. Everything else is a
plain TypeScript game in `game/` that owns a three.js renderer and knows nothing
about React.

```
app/page.tsx
  └─ components/GhostlineGame.tsx   owns a Game, holds settings and best scores
       ├─ Hud.tsx                   reads HudState (with Crosshair and Scope)
       ├─ SniperHud, SniperScope    scope, reticle and sniper readouts
       ├─ SniperSetup, RifleDialog  the rifle on the main menu
       ├─ TouchControls.tsx         on-screen controls on phones and tablets
       ├─ Menus.tsx + Controls.tsx  main menu, pause, results
       ├─ SettingsDialog, PatchNotes, ShareDialog
       └─ <div class="stage">       Game appends its canvas here
                 │
                 ▼
            game/Game.ts            loop, input, rules
```

The boundary between the two is small:

| Direction | Through |
| --- | --- |
| React → game | `updateSettings`, `start`, `resume`, `quit`, `dispose` |
| Game → React | The `onHud(HudState)` callback |

`HudState` (in `game/config.ts`) is emitted at most 30 times a second, and at
once on events such as firing or switching weapon. One-off effects (hit markers,
damage arcs, announcements, the kill feed) carry an `id` that increases each
time; the HUD uses it as a React `key` so the CSS animation restarts.

`phase` is one of:

```
menu ──start──▶ warmup (timed only) ──cross the gate──▶ live ──▶ over
  ▲                                                               │
  └──────────────────────────── quit ─────────────────────────────┘
```

Free roam goes straight from `menu` to `live`. Pausing is a separate `paused`
flag that follows pointer lock.

## The frame

`Game.tick` runs on `requestAnimationFrame`. Elapsed time is capped at 0.1 s and
split into steps of at most 0.05 s. Each `update` does, in order:

1. `Player.update`: movement, collision, parkour, fall damage
2. Gate check in the timed warm-up
3. Melee and grenade timing
4. Weapon: spin-up, reload, fire, spread and recoil
5. Bots: think, move, shoot; remove the dead and lost; spawn replacements
6. `Ballistics`, `Grenades`, `Pickups`, `Effects`
7. Sector and combo timers
8. The player's own legs
9. Clock and end-of-round check
10. HUD emit

`render` then draws the world, clears depth, and draws the first-person weapon
from its own scene and camera so it never clips into walls. A scoped sniper
skips the weapon pass and the HUD draws the scope.

## Modules

### Rules and data

| File | Contents |
| --- | --- |
| `game/config.ts` | Settings, difficulty, quality presets, `HudState` |
| `game/arsenal.ts` | Player weapon stats, loadout, damage falloff |
| `game/enemies.ts` | Enemy guns, types, sector scaling, third-person gun models |
| `game/director.ts` | `Director` (sectors and combo) and `Pickups` |
| `game/controls.ts` | Actions, default keys and saved bindings |
| `game/patch-notes.ts` | Notes shown from the menu |

### The round

`Game` is the top of a chain of classes in `game/session/`, each adding one
concern to the one before: `state`, `display`, `scoring`, `gunplay`, `combat`,
`enemies`, `input`.

### World

| File | Contents |
| --- | --- |
| `game/level/` | `buildArena`, `buildDistrict`, `buildDockyard` and `buildWarzone`; the two open maps share `open.ts`, and `war-scenery.ts` dresses the war zone |
| `game/merge.ts` | Merges meshes that share a material to cut draw calls |
| `game/nav.ts` | `NavGrid`: walkable heights and A* routes |

A `Level` is a visible `THREE.Group` plus `solids`, a list of axis-aligned boxes
(`THREE.Box3`). The same boxes are used for player collision, enemy movement,
line of sight, bullets and grenades. There are no slopes or rotated colliders.

Each level and its navigation grid are built the first time the mode is selected
and then cached.

### Actors

| File | Contents |
| --- | --- |
| `game/player.ts` | First-person controller |
| `game/parkour.ts` | `findLedge` and `findWall` |
| `game/bots/` | `Bot`, built up as `body`, `arms`, `moves`, `brain` and `index`; `hasLineOfSight`, `Habits` learned about the player, and the cover and firing-post search in `tactics.ts` |
| `game/rig.ts` | Jointed humanoid with two-bone inverse kinematics |
| `game/animator.ts` | Procedural poses, blended between movements |

### Combat and presentation

| File | Contents |
| --- | --- |
| `game/ballistics.ts` | Bullets with travel time and drop, stopped by cover in front of the gun |
| `game/grenades.ts` | Bouncing fused grenades |
| `game/effects.ts` | Tracers, sparks, dust, holes, casings |
| `game/weapon/` | First-person weapon models and animation; shared shape helpers in `kit.ts` |
| `game/audio/` | Synthesised sounds, and the fight and finale songs |
| `game/glow.ts`, `disco.ts`, `fireworks.ts` | The sector-clear sweep and the finale show |
| `game/share-card.ts`, `card-art.ts` | The result card drawn in the browser |
| `app/share/` | The page and picture behind a shared link |

### Warzone

`SniperMission` in `game/sniper/mission.ts` runs a round; `Game` holds one as
`mission` while the mode is Warzone (`sniper` in code and saved data), and `HudState.sniper` carries its readouts.

| File | Contents |
| --- | --- |
| `game/sniper/mission.ts` | The round: controls, each frame, the shooter's body and aim |
| `game/sniper/mission-base.ts` | The round's state and setup, and `MissionContext` |
| `game/sniper/mission-guns.ts` | Working and firing the two rifles |
| `game/sniper/mission-report.ts` | Hits, scoring, the last shot and the HUD data |
| `game/sniper/tuning.ts` | The round's fixed figures |
| `game/sniper/physics.ts` | Atmosphere, drag, spin, integration and penetration; plain numbers with no three.js |
| `game/sniper/ballistics.ts` | Bullets in flight against the level and people |
| `game/sniper/handling.ts` | Breath, pulse, sway and recoil |
| `game/sniper/loadout.ts` | Rifle parts and their figures |
| `game/sniper/carbine.ts` | The assault rifle: heat, recoil and scatter |
| `game/sniper/crowd.ts`, `actors.ts` | Goons and civilians: senses, alarm, behaviour |

`buildWarzone` also marks what each solid is made of (`SUBSTANCE`), which decides
whether a round goes through it, and lists where people start, hide and drive in
from. Those spots must stay clear of solids when the town is changed.

## Enemy AI

Each `Bot.update` returns a `BotAction` (a shot, a grenade, or nothing), and
`Game.perform` turns it into effects and damage. Bots never change player state
themselves.

A bot is in one of these, checked in order: dead, dropping in, traversing (climb
or leap), rolling or sliding, airborne, or thinking. When thinking it:

1. Walks you down and keeps firing, if it is the juggernaut; the rest do not
   apply to it.
2. Looks for cover if it is reloading, badly hurt or being shot at.
3. With a clear view and no need to hide, leans out, stands up or shuffles along
   until its gun has a line.
4. Runs to its cover, then ducks and pops up from it.
5. May use an ability (slide, dodge roll or jump).
6. Otherwise heads for a place to fight from, stops or strafes at its
   preferred range, closes on the player, or patrols outside combat.

Enemy gunfire is not simulated as bullets. Each pellet rolls against a hit
chance built from the sector accuracy, the gun, the distance and whether the
player is moving. Tracers are drawn to match the result.

### Navigation

`NavGrid` samples the level into one-metre cells holding the height a body can
stand at. A* links them with four move types:

| Move | Rule |
| --- | --- |
| `walk` | Height change up to 0.45 m |
| `climb` | Up to 2.7 m higher |
| `drop` | Up to 6.5 m lower |
| `leap` | Across a gap of two or three cells |

The last three are only used by "agile" routes. When the goal cannot be reached,
the route ends at the closest reachable cell.

## Animation

`Rig` builds a humanoid from simple shapes and solves arms and legs with
two-bone IK. Its body meshes are tagged with a hit zone (`head`, `body`, `legs`)
and their owner, which is how `Ballistics` knows what was hit.

`Animator` builds a full target pose every frame for the current motion and
crossfades over 0.18 s when the motion changes. Walking turns the hips into the
direction of travel and counter-turns the spine, so the aim does not move. The same classes, with
`legsOnly`, draw the player's legs when looking down.

## Audio

Every sound is rendered into sample buffers once, when audio is unlocked by a
user gesture, from filtered noise, pitch-dropping thumps and short resonances.
Playback varies the pitch, and a shared generated room reverb and a compressor
sit on the output. Distant enemy shots and explosions are quieter and duller.

## Input

Input is read only while the canvas holds pointer lock, except Y (restart) and F
(resume). Raw mouse movement is requested where the browser supports it. Ctrl+W
cannot be blocked on Windows and Linux, so walk defaults to B there and the page
asks before closing during a round. Alt and Ctrl shortcuts are suppressed while
the pointer is locked, and held keys are released when the window loses focus.

## Persistence

| Key | Value |
| --- | --- |
| `ghostline.settings` | Settings as JSON |
| `ghostline.best.<difficulty>` | Best 1 minute score |
| `ghostline.best.<difficulty>.<seconds>` | Best score for other lengths |
| `ghostline.best.<difficulty>.freeroam` | Best free roam score on the District |
| `ghostline.best.<difficulty>.freeroam.dockyard` | Best free roam score on the Dockyard |
| `ghostline.best.<difficulty>.sniper` | Best sniper score |
| `ghostline.songs` | The sector 10 song heard last |

Storage errors are ignored, so the game still works when storage is blocked.
Saved settings from older versions are merged over the defaults.

## Performance

- At most 2560 × 1440 pixels are drawn per frame.
- **Auto** adjusts resolution between 0.5× and 1.75×, starting at 1.5×: it steps down when frames
  average over 20 ms, and steps up after several smooth seconds.
- **Low** uses 0.65× resolution and caps enemies at 6. **High** uses the screen's
  resolution up to 1.75×.
- Antialiasing is off on machines with four cores or fewer.
- Shadows are on by default. When on, only each level's sun casts them, from a
  single 2048 × 2048 map.
- Static scenery is merged by material, and the arena uses few lights.
