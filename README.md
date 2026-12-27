# Ghostline

A first-person arena shooter with parkour that runs in the browser, built with
Next.js (App Router), React and three.js. All art is procedural geometry and all
sound effects are synthesised in the browser. The only asset files are the songs
for [sector 10 and the finale](docs/gameplay.md#songs), and the game runs
without them.

What changed in each version is in the [changelog](CHANGELOG.md) and under
**Patch notes** on the main menu.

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

Open http://localhost:3000. Use a browser with WebGL. On macOS, Windows and Linux
you play with a mouse and keyboard; phones and tablets get
[touch controls](docs/gameplay.md#touch-controls) and play sideways.

Putting it online is covered in
[Deploying](docs/development.md#deploying).

Project layout and tuning are in [Development and tuning](docs/development.md).

Other commands:

| Command | Does |
| --- | --- |
| `npm run typecheck` | Type-checks without emitting files |
| `npm run build` | Production build |
| `npm start` | Serves the production build |

## Play

**Free roam** (default) drops you into one of two open maps: the District, with
rooftops, gaps and wall-run walls, or the Dockyard, a harbour with a moored freighter, a warehouse and a rail yard. It lasts until you go down. Spare ammo is limited.

**Timed session** is the training bay: walk through the green ring to start the
clock (1, 2, 3 or 5 minutes). Spare ammo is unlimited, and the round also ends if
you go down.

**Warzone** puts you on a rooftop over a war zone, a town laid out in districts
from a market to the goons' headquarters. Carry a sniper and an assault rifle, allow for drop and
wind, pick off the goons, spare the civilians and do not get seen. See the
[warzone guide](docs/gameplay.md#warzone).

Free roam and timed sessions are split into sectors. Clearing a sector's kills restocks you and
starts a harder one. Chaining kills builds a score multiplier. Health does not
come back on its own: each kill returns 25, and clearing a sector restores it.

Sector 9 is a juggernaut boss fight. In sector 10 you wear the suit yourself,
and clearing it ends the round with a light show and a result you can share.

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
| 6 | Minigun | Unlocks in sector 3; 200 rounds; spins up before firing |

### Controls

These are the defaults. To change one, open **Settings** on the
menu or pause screen, choose the **Controls** tab, click its key, then press the new key or mouse button. If another action
has it, the two swap. Esc and the mouse wheel are fixed. Your controls are saved
in the browser.

| Input | Action |
| --- | --- |
| WASD | Move |
| Shift (hold, moving forward) | Sprint |
| Ctrl on Mac, B on Windows and Linux (hold) | Walk slowly, with no footstep sound |
| C / Space | Crouch / jump |
| Z | Prone / get up |
| C while sprinting | Slide |
| Space near a ledge (or hold it mid-air) | Vault or climb |
| Sprint into something low | Vault |
| W along a wall while airborne, then Space | Wall run, wall jump |
| C just before a hard landing | Roll (no fall damage) |
| V / G | Melee (stronger when sliding or airborne) / grenade (hold to aim, release to throw) |
| T | Grenade launcher (juggernaut suit, sector 10) |
| C or Shift while sliding | Slide cancel |
| Space while sliding | Slide jump |
| Q / E (hold) | Lean left / right |
| Left / right click | Fire / aim down sight |
| R | Reload |
| F | Insert armour plate |
| 1-6 or wheel / X | Switch weapon / last weapon |
| Y | Quick restart |
| Esc, then F or click | Pause, resume |

## Performance and screen sizes

Graphics is set to **Auto** by default, which lowers the resolution while frames
are slow and raises it again when there is room. **Low** renders at a reduced
resolution and fields at most six enemies at once. **High** renders sharper. The
menus and HUD adapt to the window size, down to small and short windows.

The **Settings** dialog, on the menu and pause screen, has a tab for each
group. Besides Quality, its Graphics and Display tabs have:

| Option | Values | Default |
| --- | --- | --- |
| Shadows | On, Off. Sun shadows; costs frame rate | On |
| Effects | Full, Reduced (fewer sparks, dust and bullet holes) | Full |
| Field of view | 65° to 95° from the hip | 74° |
| Brightness | 60% to 160% | 100% |
| Glow | On, Off. Bloom around lit strips and flashes; costs frame rate | Off |
| FPS counter | On, Off | Off |

## Saved data

Settings and best scores are kept in the browser's `localStorage`. Best scores
are separate for each mode, difficulty and session length. Settings and best
scores stay in your browser. When hosted on Vercel, page views are counted with
Vercel Analytics. A shared link carries your score and stats so the site can
draw the card.

## Credits

Developed by Debarun Lahiri
([GitHub](https://github.com/debarunlahiri/),
[LinkedIn](https://www.linkedin.com/in/debarun-lahiri-a67875126/)).
