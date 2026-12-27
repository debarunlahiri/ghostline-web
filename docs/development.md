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
| `app/` | The game page, the `/share` page and card, root layout and styles (`globals.css` imports `styles/`) |
| `components/` | React menus, HUD and controls list |
| `public/` | The songs |
| `game/` | The game itself, plain TypeScript and three.js (see [Architecture](architecture.md)) |
| `docs/` | These guides |

`/share/card` is the only server route. It draws the result card as a picture.
`next.config.mjs` stops `next dev` writing `AGENTS.md` into the project.

## Deploying

The project is a standard Next.js app, so hosts such as Vercel need no extra
configuration.

- `NEXT_PUBLIC_SITE_URL` (optional) is the public address used in share links.
  Without it, the address the page is served from is used.
- `WEBSITE` in `components/ShareDialog.tsx` is the address named in posts made
  from your own computer. Change it, and add its DNS record, to match your site.
- The songs in `public/` are served to anyone who visits. Only publish music you
  have permission to share.

Page views are counted by `<Analytics />` in `app/layout.tsx`. Turn on Analytics
in the Vercel project to see them.

## Releasing

Set the new version with `npm version`, then describe it in `CHANGELOG.md` and
`game/patch-notes.ts`. The menu shows the version and these notes.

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
- Low graphics, and a narrow or short window
- Sector 10, the finale and sharing
- Windows or Linux keys (walk is on B there)

## Where to change things

| To change | Edit |
| --- | --- |
| Weapon damage, fire rate, recoil, falloff | `WEAPONS` in `game/arsenal.ts` |
| Difficulty presets, health per kill, star targets | `game/config.ts` |
| Actions and their default keys | `game/controls.ts` |
| Enemy types and their guns | `ARCHETYPES`, `ENEMY_GUNS` in `game/enemies.ts` |
| Sector ramp and when abilities unlock | `sectorRules` in `game/enemies.ts` |
| Break length, combo, pickups and their shapes | `game/director.ts` |
| How enemies pick cover and firing places | `game/bots/tactics.ts` |
| When enemies hide, push or dodge | `game/bots/brain.ts`, `game/bots/moves.ts`, `game/bots/tuning.ts` |
| Walking, running and other body poses | `game/animator.ts` |
| First-person gun shapes and sights | `game/weapon/models/`, helpers in `game/weapon/kit.ts` |
| Crosshair and sniper scope | `components/Crosshair.tsx`, `components/Scope.tsx` |
| Movement speeds, slide, wall run, fall damage | Constants at the top of `game/player.ts` |
| Vault and climb heights | `game/parkour.ts` (and `CLIMB` in `game/nav.ts` for enemies) |
| Scoring bonuses, drops | `game/session/scoring.ts`, `game/session/state.ts` |
| Melee, grenades, the suit's slam | `game/session/combat.ts` |
| Spawning, the horde, the dancers | `game/session/enemies.ts` |
| Finale timing and order | `game/Game.ts`, `game/audio/finale.ts` |
| Lights and fireworks | `game/glow.ts`, `game/disco.ts`, `game/fireworks.ts` |
| Result card | `game/share-card.ts` and `app/share/card/route.tsx`; keep them alike. Shared shapes are in `game/card-art.ts` |
| Grenade fuse and radius | `game/grenades.ts` |
| Maps | `buildArena`, `buildDistrict`, `buildDockyard`, `buildWarzone` in `game/level/`; the two free roam maps share `open.ts` |
| Sniper rifle parts and ballistics | `game/sniper/loadout.ts`, `game/sniper/physics.ts` |
| Goons and civilians | `game/sniper/crowd.ts` |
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

1. Add the action and its default key to `game/controls.ts`.
2. Handle it in `press` and `release` in `game/session/input.ts`.
3. List it in `components/Controls.tsx` and the README.

## Things to keep in mind

- Colliders are axis-aligned boxes only. A rotated mesh will not collide as it
  looks.
- A change to level geometry also changes navigation, which is built from the
  same boxes. Check that spawn points are still clear.
- Anything added to the scene must be freed in `dispose`.
- `localStorage` keys hold players' best scores. Keep them stable.
