# Development and tuning

[Back to the README](../README.md)

## Setup

Node 20.9 or newer.

```bash
npm install
```

```bash
npm run dev
```

The project uses Next.js 16, React 19, three.js and TypeScript in strict mode.
Imports may use the `@/` alias for the project root. This Next.js version differs
from older ones, so read the guides in `node_modules/next/dist/docs/` before
changing framework code.

## Project layout

| Folder | Holds |
| --- | --- |
| `app/` | The single page, root layout and styles (`globals.css` imports `styles/`) |
| `components/` | React menus, HUD and controls list |
| `game/` | The game itself, plain TypeScript and three.js (see [Architecture](architecture.md)) |
| `docs/` | These guides |

There are no API routes, environment variables or asset files.

## Checking a change

There is no automated test suite. Run the type check and a build:

```bash
npm run typecheck
```

```bash
npm run build
```

Then play it. Worth covering after a gameplay change:

- Both modes, from the menu to the results screen
- Pause, resume and Y to restart
- A sector change (sector 3 also unlocks the minigun)
- Low graphics, and a narrow window

## Where to change things

| To change | Edit |
| --- | --- |
| Weapon damage, fire rate, recoil, falloff | `WEAPONS` in `game/arsenal.ts` |
| Difficulty presets, health per kill, star targets | `game/config.ts` |
| Actions and their default keys | `game/controls.ts` |
| Enemy types and their guns | `ARCHETYPES`, `ENEMY_GUNS` in `game/enemies.ts` |
| Sector ramp and when abilities unlock | `sectorRules` in `game/enemies.ts` |
| Break length, combo, pickups | `game/director.ts` |
| Movement speeds, slide, wall run, fall damage | Constants at the top of `game/player.ts` |
| Vault and climb heights | `game/parkour.ts` (and `CLIMB` in `game/nav.ts` for enemies) |
| Scoring bonuses, drops, melee, spawning | `game/Game.ts` |
| Grenade fuse and radius | `game/grenades.ts` |
| Maps | `buildArena`, `buildDistrict` in `game/level/` |
| Sounds | `buildBank` in `game/audio/bank.ts` |
| HUD, menus, listed controls | `components/`, `app/styles/` |

When you change a number that the [gameplay guide](gameplay.md) lists, update the
guide too.

## Common additions

### A weapon

1. Add its id to `WeaponId` and its stats to `WEAPONS` in `game/arsenal.ts`.
2. Add it to `LOADOUT`; the position sets its number key.
3. Build its first-person model in `game/weapon/models/`, and add it to `buildModels` there.
4. Add its gunshot in `buildBank` in `game/audio/bank.ts`, under the same id.
5. Add its icon to `ICONS` in `components/Hud.tsx`.
6. Update the key range shown in `components/Controls.tsx`.

Set `sector` to unlock it later.

### An enemy type

1. Add its id to `ArchetypeId` and its entry to `ARCHETYPES` in
   `game/enemies.ts`. `from` is the first sector it appears in.
2. For a new gun, also add `ENEMY_GUNS`, `GUN_BLOCKS` and `GRIPS` entries.
3. Check the type-specific rules: abilities and grenades in `game/bots/`, and
   the alive cap in `Director.pick`.

### A control

1. Handle it in `Game.bindInput`.
2. Add its key code to `BLOCKED_KEYS` so the browser does not act on it.
3. List it in `components/Controls.tsx` and the README.

## Things to keep in mind

- Colliders are axis-aligned boxes only. A rotated mesh will not collide as it
  looks.
- A change to level geometry also changes navigation, which is built from the
  same boxes. Check that spawn points are still clear.
- Anything added to the scene must be freed in `dispose`.
- `localStorage` keys hold players' best scores. Keep them stable.
