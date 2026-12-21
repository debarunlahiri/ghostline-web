# Ghostline

A first-person arena shooter with parkour that runs in the browser, built with
Next.js (App Router), React and three.js. All art is procedural geometry and all
sound is synthesised in the browser, so there are no asset files.

## Documentation

| Document | Read it for |
| --- | --- |
| [Gameplay guide](docs/gameplay.md) | Modes, movement, weapons, enemies, sectors and scoring |
| [Architecture](docs/architecture.md) | How the code fits together, frame by frame |
| [Development and tuning](docs/development.md) | Running, checking, and where to change each number |

## Run

Needs Node 20.9 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Use a desktop browser with WebGL, a mouse and a
keyboard.

Project layout and tuning are in [Development and tuning](docs/development.md).

Other commands:

| Command | Does |
| --- | --- |
| `npm run typecheck` | Type-checks without emitting files |
| `npm run build` | Production build |
| `npm start` | Serves the production build |

## Play

**Free roam** (default) drops you into an open district with rooftops, gaps and
wall-run walls. It lasts until you go down. Spare ammo is limited.

**Timed session** is the training bay: walk through the green ring to start the
clock (1, 2, 3 or 5 minutes). Spare ammo is unlimited, and the round also ends if
you go down.

Both modes are split into sectors. Clearing a sector's kills restocks you and
starts a harder one. Chaining kills builds a score multiplier. Health does not
come back on its own: each kill returns 25, and clearing a sector restores it.

Bullets have travel time, drop and range falloff. You are most accurate standing
still, so counter-strafe before firing.

### Weapons

| Key | Weapon | Notes |
| --- | --- | --- |
| 1 | Assault rifle | Climbs, drifts right, then back left |
| 2 | SMG | Fast and mobile, weak at range |
| 3 | Pump shotgun | Deadly up close; a shot interrupts reloading |
| 4 | Bolt sniper | One body shot kills lighter enemies; only accurate scoped |
| 5 | Sidearm | Quick to aim, semi-automatic |
| 6 | Minigun | Unlocks in sector 3; 150 rounds; spins up before firing |

### Controls

| Input | Action |
| --- | --- |
| WASD | Move |
| Shift (hold, moving forward) | Sprint |
| Ctrl (hold) | Walk slowly, with no footstep sound |
| C / Space | Crouch / jump |
| C while sprinting | Slide |
| Space near a ledge (or hold it mid-air) | Vault or climb |
| Sprint into something low | Vault |
| W along a wall while airborne, then Space | Wall run, wall jump |
| C just before a hard landing | Roll (no fall damage) |
| V / G | Melee (stronger when sliding or airborne) / grenade |
| C or Shift while sliding | Slide cancel |
| Space while sliding | Slide jump |
| Q / E (hold) | Lean left / right |
| Left / right click | Fire / aim down sight |
| R | Reload |
| 1-6 or wheel / X | Switch weapon / last weapon |
| Y | Quick restart |
| Esc, then F or click | Pause, resume |

## Performance and screen sizes

Graphics is set to **Auto** by default, which lowers the resolution while frames
are slow and raises it again when there is room. **Low** renders at a reduced
resolution and fields at most six enemies at once. **High** renders sharper. The
view and HUD adapt to the window size.

## Saved data

Settings and best scores are kept in the browser's `localStorage`. Best scores
are separate for each mode, difficulty and session length. Nothing is sent to a
server.

## Credits

Developed by Debarun Lahiri
([GitHub](https://github.com/debarunlahiri/),
[LinkedIn](https://www.linkedin.com/in/debarun-lahiri-a67875126/)).
