# Gameplay guide

[Back to the README](../README.md)

## Modes

| | Free roam | Timed session |
| --- | --- | --- |
| Map | Open district, 88 × 88 m | Training bay with three halls |
| Starts | At once, with 2.5 s of quiet | When you walk through the green ring |
| Ends | When you go down | When the clock runs out, or you go down |
| Spare ammo | Limited | Unlimited |
| HUD clock | Time survived | Time left |
| Star targets | None | Three |

Session lengths are 1, 2, 3 (default) or 5 minutes. Star targets are 1500, 3000
and 4500 points per minute of session length, so a 3 minute session needs 4500,
9000 and 13500.

The district has four quarters, each a staircase of roofs (1.2 m, 3.2 m and
5.4 m) with gaps to leap, low walls to vault, a central tower and long walls for
wall running.

## Difficulty

These are the base values. Sectors scale them (see [Sectors](#sectors)).

| | Rookie | Agent (default) | Phantom |
| --- | --- | --- | --- |
| Enemies at once | 3 | 4 | 6 |
| Reaction (s) | 1.1 | 0.75 | 0.5 |
| Accuracy | 0.25 | 0.40 | 0.55 |
| Damage | 5 | 7 | 9 |
| Speed (m/s) | 2.3 | 2.9 | 3.4 |

## Settings

Mode, difficulty and session length are chosen on the main menu. Graphics,
sensitivity (0.2 to 3), volume and crosshair colour can also be changed while
paused.

The mode, difficulty and session length cannot be changed during a round. The
pause screen offers Restart and Main menu.

## Results

A round ends on a results screen showing your score, the sector reached, kills,
accuracy, headshot rate and your best score. Free roam also shows how long you
survived. A new personal best is called out. Press Y to play again.

## Movement

| Action | Speed or limit |
| --- | --- |
| Run | 5.4 m/s |
| Sprint | 7.4 m/s |
| Walk (Ctrl) | 2.6 m/s |
| Crouch | 2 m/s |
| Backwards | 85% of the above |
| Leaning | Up to 30% slower |

Each weapon also scales your speed, from 72% with the minigun to 110% with the
sidearm. Scoping the sniper halves your speed.

- **Sprint** needs Shift and forward. Firing or aiming drops you out of it, and
  the gun takes 0.12 s to come back up.
- **Slide** only starts from a sprint. It bursts to about 9.4 m/s, lasts up to
  0.75 s and can be steered slightly. It is much more accurate than running.
- **Slide cancel** (C or Shift) stands you up again and keeps your speed.
  **Slide jump** carries the momentum into the air.
- **Vault** obstacles up to 1.35 m. **Climb** ledges up to 2.7 m. Anything under
  0.45 m is simply stepped up.
- **Wall run** needs forward held and some speed while airborne beside a tall
  wall. It lasts 1.5 s at most, and you get one run per wall until you land.
  Space kicks off.
- **Roll** by pressing C shortly (within 0.4 s) before a hard landing. A landing
  faster than 10.5 m/s without a roll costs health.
- **Lean** with Q or E. It stops short of walls and is off while sprinting or
  sliding.

## Shooting

Bullets travel at each weapon's muzzle velocity, drop under gravity and vanish
after 150 m.

The cone your shots can land in grows when you move faster than 1.7 m/s, when you
are airborne and during sustained fire. It shrinks when you crouch or aim. A
click made up to 0.15 s before the gun is ready still fires (not the minigun).

Switching weapon takes 0.4 s. Switching, meleeing and throwing a grenade all
cancel a reload.

### Weapon stats

| Weapon | Magazine | Seconds per shot | Reload (s) | Head | Body | Legs |
| --- | --- | --- | --- | --- | --- | --- |
| Assault rifle | 30 | 0.10 (auto) | 1.6 | 130 | 34 | 25 |
| SMG | 35 | 0.067 (auto) | 1.4 | 105 | 26 | 20 |
| Pump shotgun | 6 | 0.85 | 0.45 per shell | 40 × 9 | 17 × 9 | 12 × 9 |
| Bolt sniper | 5 | 1.3 | 2.7 | 300 | 120 | 75 |
| Sidearm | 12 | 0.15 | 1.15 | 105 | 30 | 22 |
| Minigun | 150 | 0.045 (auto) | 4.2 | 70 | 18 | 14 |

Damage is full up to a distance, then fades to a floor:

| Weapon | Full damage up to (m) | Fade length (m) | Lowest share | Muzzle velocity (m/s) |
| --- | --- | --- | --- | --- |
| Assault rifle | 18 | 70 | 78% | 450 |
| SMG | 10 | 40 | 55% | 320 |
| Pump shotgun | 6 | 24 | 30% | 300 |
| Bolt sniper | 100 | none | 100% | 700 |
| Sidearm | 12 | 40 | 65% | 340 |
| Minigun | 14 | 50 | 60% | 420 |

The **minigun** unlocks in sector 3. It takes 0.6 s to spin up; holding aim keeps
the barrels turning so it is ready.

In free roam you carry 5 spare magazines per weapon (2 for the minigun).

## Melee and grenades

- **Melee** reaches 2.4 m and does 75 damage, or 180 while sliding or airborne.
- **Grenades** bounce and explode after 1.9 s, with a 6 m radius. Walls block the
  blast. Yours do up to 190 damage to enemies and up to 45 to you. Enemy grenades
  do up to 65, and the HUD points to any that are close.
- You start with 3 grenades and can hold 4.

## Enemies

| Type | From sector | Gun | Health | Speed | Kill score |
| --- | --- | --- | --- | --- | --- |
| Grunt | 1 | Pistol | 90 | 1.0× | 100 |
| Runner | 2 | SMG | 80 | 1.3× | 130 |
| Trooper | 3 | Rifle | 110 | 1.0× | 150 |
| Breacher | 4 | Shotgun | 150 | 1.15× | 180 |
| Marksman | 5 | Sniper | 80 | 0.85× | 220 |
| Heavy | 6 | Light machine gun | 280 | 0.68× | 320 |
| Elite | 7 | Rifle | 200 | 1.3× | 350 |

Health is scaled by the sector. No more than two marksmen or two heavies are
picked while two of that type are alive.

What they do:

- Drop in from above, turn to face you, and fire only after a reaction delay.
- Strafe to hold their gun's preferred range and give ground if you walk up
  within 3.5 m.
- Hit less often when you are moving faster than 3 m/s or are far away.
- Reload when empty, and from sector 3 look for cover while doing it.
- **Marksmen** show a red laser for 1.1 s before firing. Break line of sight or
  move.
- Climb after you if you are up high. From sector 2 they also climb, drop and
  leap on their routes.
- Dodge-roll from sector 3, slide in from sector 4 (short-range guns) and jump
  from sector 5. Heavies and marksmen do none of these.
- Troopers, breachers and elites throw grenades from sector 4.

An enemy that has not seen you for 8 s and is over 18 m away, or has not seen you
for 16 s, is removed and replaced nearby.

## Sectors

Kill the quota to clear a sector. A 4 s break follows, then the next one starts.
Clearing restores full health and spare ammo and gives 2 grenades.

| Sector | Kills needed | New | Headline |
| --- | --- | --- | --- |
| 1 | 4 | Grunts | Light patrol |
| 2 | 6 | Runners, enemy climbing | Runners can climb |
| 3 | 8 | Troopers, dodging, cover, minigun | Riflemen who dodge |
| 4 | 10 | Breachers, sliding, grenades | Breachers slide in with grenades |
| 5 | 12 | Marksmen, jumping | Marksmen: watch for lasers |
| 6 | 14 | Heavies | Heavy armour |
| 7 | 16 | Elites | Elite squad |
| 8+ | 18 | | Elite squad |

With `n` = sector − 1, the difficulty values scale like this:

| Value | Formula |
| --- | --- |
| Enemies at once | base + floor(0.8n), at most 11 (6 on Low graphics) |
| Reaction (s) | base × 1.3 × 0.9ⁿ, at least 0.22 |
| Accuracy | base × 0.7 + 0.04n, at most 0.75 |
| Damage | base × (1 + 0.07n), factor at most 1.7 |
| Enemy health | type health × (1 + 0.08n), factor at most 1.9 |
| Speed | base × (0.85 + 0.06n), factor at most 1.45 |

A sector never fields more enemies than it still needs.

## Scoring

Points are only counted while the round is live.

| Event | Points |
| --- | --- |
| Trigger pull that hits | 10 |
| Trigger pull that hits a head | 15 more |
| Kill | (type score + bonuses) × combo |

A shotgun blast counts once, however many pellets land.

| Bonus | Points | When |
| --- | --- | --- |
| Headshot | 50 | The killing trigger pull hit a head |
| Wall run | 75 | Killed while wall running |
| Sliding | 50 | Killed while sliding |
| Vault, climb or roll | 75 | Killed during that move |
| Airborne | 50 | Killed while in the air |
| Long shot | 50 | Over 30 m |
| Melee | 50 | Melee kill |
| Drop kick | 100 | Melee kill while sliding or airborne |
| Grenade | 25 | Grenade kill |

Only one of the movement bonuses (wall run, sliding, vault/climb/roll, airborne)
applies to a kill.

The **combo** rises by one for each kill within 4.5 s of the last, up to ×5.

## Health and supplies

Health is 100. It does not regenerate. A kill returns 25; clearing a sector
restores it all.

A killed enemy may drop one item. Walk over it to collect; it disappears after
25 s, and you only pick it up if you can use it.

| Drop | Chance | Gives |
| --- | --- | --- |
| Health | 35%, only when you are under 60 | 35 health |
| Ammo | 20% when under 60 health, otherwise 55% | One magazine per weapon, at most 50 rounds each (free roam only) |
| Grenade | 10% | 1 grenade |
