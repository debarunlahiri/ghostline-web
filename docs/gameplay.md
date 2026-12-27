# Gameplay guide

[Back to the README](../README.md)

## Modes

| | Free roam | Timed session |
| --- | --- | --- |
| Map | District or Dockyard, 88 × 88 m each | Training bay with three halls |
| Starts | At once, with 2.5 s of quiet | When you walk through the green ring |
| Ends | When you go down | When the clock runs out, or you go down |
| Spare ammo | Limited | Unlimited |
| HUD clock | Time survived | Time left |
| Star targets | None | Three |

Session lengths are 1, 2, 3 (default) or 5 minutes. Star targets are 1500, 3000
and 4500 points per minute of session length, so a 3 minute session needs 4500,
9000 and 13500.

Free roam has two maps, chosen on the main menu. Best scores are kept for each.

The **Dockyard** is a harbour on a clear morning, with the sea all round. A
freighter is moored along the north side, with gangways up to its deck and bridge.
A walled warehouse stands to the west, a rail line with wagons to leap between and a
locomotive crosses the middle, lorries stand parked, and an uneven container yard fills the east. Tall refrigerated
units on the quay are there to wall run. Its own sky shows
in the sectors that would be at dusk.

The **District** has four quarters, each a staircase of roofs (1.2 m, 3.2 m and
5.4 m) with gaps to leap, low walls to vault, a central tower and long walls for
wall running.

## Warzone

You start on a rooftop at the south end of a shelled town. Kill every goon to
win. The round also ends if you go down or run out of ammunition.

| Action | Key |
| --- | --- |
| Sniper rifle, assault rifle | 1, 2 (or Last weapon to swap) |
| Scope or red dot | Right click |
| Zoom | Wheel, or = and − |
| Hold breath | Shift, while scoped |
| Zero range (100 to 400 m) | ↑ and ↓ |
| Scope focus (automatic unless turned) | ← and → |

### Getting down

You can leave the rooftop. The stairs are at its back right corner, behind you
when you start, and lead back up again. Down in the streets you are closer to your
targets, and much easier to see.

### The town

Four cross streets run across it, marking off the districts. Ranges are
approximate, measured from the south end of the roof.

| From | District | Look for |
| --- | --- | --- |
| Under 100 m | Outskirts | Two lone houses |
| 100 m | Market | Stalls on tan paving, houses with red trim |
| 150 m | Homes | White houses with blue trim, in two matching rows |
| 200 m | Depot | Containers in ranks on grey gravel |
| 250 m | Goon HQ | The large building closing the road |

The clock tower stands east of the homes, and the water tower west of the goons'
headquarters. Watchtowers overlook the market, the depot and the headquarters.

### Your rifle

The main menu lists the nine parts fitted: scope, suppressor, ammunition,
barrel, AR muzzle, support, stock, magazine and accessory. **Customize**, or any part, opens
the rifle window, which describes each choice and shows zoom, muzzle speed and
energy, drop and speed at 300 m, how far the shot is heard and magazine size.

### Assault rifle

A 5.56 rifle with a red dot, zeroed at 100 m: 30 rounds, 150 spare, 800 rounds a
minute. It flies by the same ballistics as the sniper rifle, and adds:

- **Recoil:** momentum above the shoulder lifts the muzzle (ω = J·h/I), and the
  climb builds through a burst, to be pulled down by hand.
- **Heat:** each round warms the barrel (Q = mcΔT). A hot barrel is longer,
  scatters more and shoots a little high until it cools.
- **Scatter:** normally distributed, plus the barrel still ringing from the last
  round. The HUD shows the standard deviation of recent shots.
- **Muzzle:** a suppressor (fitted by default) makes it heard about 48 m away
  instead of 220 m and softens the kick, but the barrel heats faster.

### Shooting

These apply to the sniper rifle.

- **Ballistics:** no bloom or random spread. Drag follows the G7 curve against
  Mach number, integrated with fourth order Runge-Kutta, with wind, spin drift,
  aerodynamic jump and the Coriolis force. Flags and smoke show the wind.
- **Weather:** each round has its own temperature, pressure, humidity, altitude
  and latitude, which change drag, muzzle speed and the speed of sound.
- **Cover:** bullets go through wood and thin steel if they have the energy, and
  skip off hard surfaces at shallow angles. Thick brick, concrete and sandbags
  stop them.
- **Damage:** it follows the energy left on arrival, so subsonic rounds may need
  a head shot.
- **Shot report:** after each impact the HUD shows range, flight time, speed,
  Mach, energy, momentum, spin, drop and drift.
- **Scope:** the reticle marks are true mils at every zoom. The ballistic
  computer tells you what to hold.
- **Breath:** breathing, tremor and pulse move the sights. Fire in the lull
  after breathing out, or hold your breath, but not for too long. Lying prone is
  steadiest; shoot through a slit in the parapet.
- **Handling:** the scope takes a moment to shoulder, the muzzle trails a quick
  swing, and the view shadows when your eye is off the lens.
- **Sound:** it takes time to travel, so a far hit is seen before it is heard,
  and enemy bullets arrive before their report.

### Staying hidden

The rifle is suppressed, but goons notice cracks, impacts, wounded friends and
bodies. A goon who radios in can be stopped by killing him first. If they make
you out, the siren sounds, backup drives in and they raid the roof. Civilians run
and hide. Pausing silences the siren.

### Scoring

| For | Points |
| --- | --- |
| Goon killed | 100 |
| Head shot | +50 |
| Target had not noticed anything | +50 |
| Beyond 150 m | + half the distance in metres |
| Winning without hitting a civilian | +500 |
| Winning without being spotted | +500 |
| Civilian hit | −250 |

Best scores are kept for each difficulty.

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

Mode, map, difficulty, session length and the sniper rifle are chosen on the main
menu. Everything else is in the Settings dialog, which also opens from the pause screen. Its tabs are:

| Tab | Settings |
| --- | --- |
| Graphics | Quality, shadows, glow, effects |
| Display | Field of view, brightness, FPS counter |
| Mouse | Sensitivity (0.2 to 3), aiming sensitivity, invert vertical |
| Controls | Key and mouse button bindings |
| Crosshair | Colour, size, centre dot (the shotgun always has its centre square) |
| Audio | Volume, music volume |

Each tab can be reset to its defaults.

Settings are saved in the browser. Key names in this guide are the defaults.

The mode, difficulty and session length cannot be changed during a round. The
pause screen offers Restart and Main menu.

## Results

A round ends on a results screen showing your score, the sector reached, kills,
accuracy, headshot rate and your best score. Free roam also shows how long you
survived. A new personal best is called out. Press Y to play again.

## Touch controls

Phones and tablets get on-screen controls, and are played sideways. Turning the
device upright pauses the round.

| Touch | Action |
| --- | --- |
| Drag on the lower left | Move; push up past the ring to sprint |
| Drag anywhere else | Look |
| FIRE | Fire; drag on it to aim while firing |
| AIM, CROUCH | Tap to start, tap again to stop |
| JUMP | Jump, vault and climb |
| NADE | Hold to aim, lift to throw; FIRE calls it off |
| PLATE | Insert armour; hold to keep going |
| RELOAD, MELEE, PRONE, SWAP | As named; SWAP steps through your weapons |
| LAUNCH | Grenade launcher, in place of SWAP in the juggernaut suit |

There is no leaning, silent walk or quick restart by touch. Restart is on the
pause screen. Some phones start a song only on a tap, so the music may begin a
moment late.

## Movement

| Action | Speed or limit |
| --- | --- |
| Run | 5.4 m/s |
| Sprint | 7.4 m/s |
| Walk (Ctrl on Mac, B elsewhere) | 2.6 m/s |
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
after 150 m. Both are exaggerated, so **lead a moving target and aim a little
high at long range**. The sniper scope has ticks below the middle for about 40,
60 and 80 m.

The cone your shots can land in grows when you move faster than 1.7 m/s, when you
are airborne and during sustained fire. It shrinks when you crouch or aim. A
click made up to 0.15 s before the gun is ready still fires (not the minigun).

Switching weapon takes 0.4 s. Switching, meleeing and throwing a grenade all
cancel a reload.

An empty magazine reloads by itself. With **Auto reload** off in Settings →
Controls, you reload with the reload key.

### Weapon stats

| Weapon | Magazine | Seconds per shot | Reload (s) | Head | Body | Legs |
| --- | --- | --- | --- | --- | --- | --- |
| Assault rifle | 30 | 0.10 (auto) | 1.6 | 130 | 34 | 25 |
| SMG | 35 | 0.067 (auto) | 1.4 | 105 | 26 | 20 |
| Pump shotgun | 6 | 0.85 | 0.45 per shell | 40 × 9 | 17 × 9 | 12 × 9 |
| Bolt sniper | 5 | 1.3 | 2.7 | 300 | 120 | 75 |
| Sidearm | 12 | 0.15 | 1.15 | 105 | 30 | 22 |
| Minigun | 200 | 0.03 (auto) | 4.2 | 47 | 12 | 9 |

Damage is full up to a distance, then fades to a floor:

| Weapon | Full damage up to (m) | Fade length (m) | Lowest share | Muzzle velocity (m/s) |
| --- | --- | --- | --- | --- |
| Assault rifle | 18 | 70 | 78% | 240 |
| SMG | 10 | 40 | 55% | 180 |
| Pump shotgun | 6 | 24 | 30% | 160 |
| Bolt sniper | 100 | none | 100% | 220 |
| Sidearm | 12 | 40 | 65% | 190 |
| Minigun | 14 | 50 | 60% | 220 |

The **minigun** unlocks in sector 3. It takes 0.6 s to spin up; holding aim keeps
the barrels turning so it is ready. It is carried low at the waist, one hand on
the rear grip and the other on the top handle, and so is the juggernaut's.

In free roam you carry 5 spare magazines per weapon (2 for the minigun).

Magazines grow by a tenth of the figure above with each sector, so spare ammo
grows with them, and each sector starts with both full. In sector 10 the rifle
holds 57 rounds. Enemies' guns and Warzone are not affected.

**Handling.** The gun moves with you: it bobs with your stride, rolls into a
strafe, trails a jump or fall, shifts when you crouch and settles when still.
Aiming steadies most of it. Movement also widens your spread, as below.

**Sights and crosshair.** The rifle aims with a small see-through red dot. The
shotgun's crosshair is four corners round a small square, which move apart as
its spread grows. The ammo counter on the gun hides while you aim; the HUD still
shows your rounds.

**Scoped** with the sniper, on your feet or crouched and with the zoom finished,
the round goes exactly where you aim, before drop.

**No-scoping.** The sniper can be fired from the hip. It is far looser than
scoped, so it works best close up and standing still.

**Accuracy.** The first round from a rested rifle, SMG, sidearm or minigun is
tighter than the ones after it. Sustained fire widens the spread, which closes
again quickly once you let up. Aiming and crouching reduce both spread and
recoil.

**Piercing.** A rifle round can pass through one enemy into the next, and a
sniper round through two. It keeps 65% of its damage each time, and a kill that
way earns a **PIERCED** bonus. Cover always stops bullets.

**Feedback.** Damage numbers float over enemies you hit, yellow for headshots.
Grenade numbers are bigger, and a grenade that catches you shows what it took.
Glancing shots spark off surfaces.

## Prone

Press **Z** to go prone, and Z, jump, crouch or sprint to get up. To stay prone
only while Z is held, set **Prone** to Hold in Settings → Controls. Being prone is
slow (0.8 m/s), tightens your spread, halves recoil and makes you a small target.

## Melee and grenades

- **Melee** reaches 2.4 m and does 75 damage, or 180 while sliding or airborne.
- **Grenades** bounce and explode after 1.9 s, with a 6 m radius. Walls block the
  blast. Yours do up to 190 damage to enemies and up to 45 to you. Enemy grenades
  do up to 65, and the HUD points to any that are close.
- Hold **G** to see the arc, where it will go off and how far the blast
  reaches. Let go to throw, or fire to call it off.
- You start with 3 grenades and can hold 4.
- The juggernaut suit in sector 10 comes with a **grenade launcher**: press
  **T**. Its shells fly fast and go off on whatever they hit, including you if it
  is close. You start with 4; grenade pickups and clearing a sector add more.

## Enemies

| Type | From sector | Gun | Health | Speed | Kill score |
| --- | --- | --- | --- | --- | --- |
| Grunt | 1 | Pistol | 90 | 1.0× | 100 |
| Runner | 2 | SMG | 80 | 1.3× | 130 |
| Trooper | 3 | Rifle | 110 | 1.0× | 150 |
| Breacher | 4 | Shotgun | 150 | 1.15× | 180 |
| Marksman | 5 | Sniper | 80 | 0.85× | 220 |
| Heavy | 6 | Light machine gun | 210 | 0.68× | 320 |
| Elite | 7 | Rifle | 200 | 1.3× | 350 |

Troopers (30%), breachers (35%), heavies (50%) and elites (40%) wear armour: that
share of their health, which is hit first. It does not make them tougher. Hits on
it show blue numbers and a blue marker, and it bursts into blue shards when it
breaks.

Health is scaled by the sector. Only one marksman and one heavy can be alive at
a time in sectors 5 and 6, and two of each from sector 7.

What they do:

- Keep their bodies clear of walls, blocks and ledge edges.
- Turn their hips the way they are going while their chest stays on you, and
  lower the gun across it when running flat out.
- Notice a sniper scope resting on them and get out of sight, a moment later.
- Drop in from above, turn to face you, and fire only after a reaction delay.
- Strafe to hold their gun's preferred range and give ground if you walk up
  within 3.5 m.
- Hit less often when you are moving faster than 3 m/s or are far away.
- In every sector, if you are crouched or prone and moving slowly, those in
  range stop (standing, crouched or prone, changing every few seconds), react sooner and, when you are crouched, aim
  35% better. Keep moving.
- Fire only with a clear line from the gun. With cover in the way they lean out
  round it, stand up over it, or shuffle along until they have an angle.
- Lean out from a corner to shoot, showing only part of themselves.
- **Learn your habits** during a round. Straight runs and a steady left-right
  strafe get easier to hit, coming out on the same side gets a faster reaction,
  and grenades are thrown ahead of you. Mix it up and they lose the thread.
  Rookie enemies learn half as well as Phantom ones.
- Go prone to shoot from a distance.
- Reload when empty, looking for cover while doing it.
- **Marksmen** show a red laser for 1.4 s before firing. Break line of sight or
  move.
- Climb after you if you are up high. They also climb, drop and
  leap on their routes.
- Dodge-roll, slide in (short-range guns) and jump, from sector 1. Heavies and
  marksmen do none of these.
- Up to sector 5, fall back to cover for a few seconds when first badly hurt.
- **From sector 6 they stay out and fight.** They no longer run for cover or
  fall back: hit one or put a scope on it and it comes at you, and one that can
  see you shoots it out where it is.
- While you shoot their way they will not hold still: they jink from side to
  side and, apart from heavies and marksmen, roll and hop. They weave as they
  close in. A hurt or reloading one ducks behind cover close by, shoots from it
  for a few seconds, then pushes on.
- **Sprint to cover as soon as they are hit**, up to sector 5, and to reload.
  They prefer cover they can shoot over, then duck and pop up from it, and move
  on if you flank them. They do not shoot while running. The juggernaut boss
  stands its ground.
- **Pick a place to fight from** with a view of you and something to duck behind,
  spread out from each other. Runners, elites and some others come at your sides
  and back. Marksmen look for high ground.
- Troopers, breachers and elites throw grenades.

An enemy that has not seen you for 8 s and is over 18 m away, or has not seen you
for 16 s, is removed and replaced nearby.

## Sectors

Kill the quota to clear a sector. An 8 s break follows, then the next one starts.
Clearing restores full health and spare ammo and gives 2 grenades. The next
sector starts with full, larger magazines.

| Sector | Kills needed | New | Headline |
| --- | --- | --- | --- |
| 1 | 4 | Grunts | Light patrol |
| 2 | 6 | Runners | Fast runners |
| 3 | 8 | Troopers, grenades, minigun | Riflemen who dodge |
| 4 | 10 | Breachers | Breachers slide in with grenades |
| 5 | 12 | Marksmen, jumping | Marksmen: watch for lasers |
| 6 | 13 | Heavies | Heavy armour |
| 7 | 13 | Elites | Elite squad |
| 8+ | 14, then one more each sector, up to 18 | | Elite squad |
| 9 | 1 | Juggernaut | One enemy |
| 10 | 60 | You wear the suit | Horde |

**Sector 9 is the juggernaut.** It fights alone: very large, slow, with 5000
health, three quarters of it armour, and a minigun it fires in long streams. It cannot be staggered or pushed back. As a
boss it also:

- Throws **three grenades at once**, spread side by side.
- **Slams the ground** if you get within a few metres. It glows and warns you
  first; get back or behind cover within a second.
- Becomes **enraged** at half: it moves faster, pauses less, hits harder and
  throws more often.

Each
time it loses another fifth, ammo, two armour plates and a grenade drop near you,
with health every second time.

**In sector 10 you are the juggernaut.** You get a minigun that never runs dry,
full health and armour, and take only a fifth of the damage. Each grenade you
throw becomes three, and melee slams everything within a few metres, every 3 s.
You cannot sprint, go prone or change weapon. Up to 22 enemies come at you at once
(12 on Low quality). Clear 60 to take it off.

When the last enemy falls, the title card holds for a few seconds, the fight
song fades and the view dips to black. Clearing sector 10 sets off a 36 second show: lights and fireworks on the beat
of a song, a band of light sweeping from side to side and disco beams swinging
overhead. A crowd of enemies dances to it around you: moonwalking, breakdancing,
spinning on their heads, flossing and doing the robot. That wins the round. A congratulations screen follows, where you can
share your result or go back to the main menu.
Sharing draws a card with your score and stats, lit by spotlights and
fireworks. See [Sharing](#sharing).

### Sharing

The share window can copy or download the card, and post to X, WhatsApp,
LinkedIn or Facebook. Where the browser supports it, **Share card** hands the
picture to your system's share menu.

- **Online**, one click opens the site with your message and a link to `/share`,
  which shows the card under the post by itself.
- **On your own computer** there is no link that others could open. The card is
  copied (or downloaded) for you to paste in, and the post names the game's web
  address. Facebook is left out, as it only takes a link.

### Songs

Sector 10 has up to four songs, `public/sector10/1.mp3` to `4.mp3`. Each visit
plays them all, one after another in a random order, and none of them twice. The
fight goes quiet if it outlasts them. The
finale uses `public/finale.mp3`; if you replace it, set its tempo in
`game/audio/finale.ts`. A missing song only means silence.

Each sector also has a theme with its own sky, haze and light, and most have a
twist. They repeat from sector 8. In the timed training bay only the haze and
soft light change.

| Sector | Theme | Twist |
| --- | --- | --- |
| 1 | Dusk | None |
| 2 | Night raid | Reaction × 1.3, damage × 1.2 |
| 3 | Toxic haze | Thick fog, enemy accuracy × 0.75 |
| 4 | Sunrise rush | Speed × 1.2, enemy health × 0.85 |
| 5 | Low gravity | Your gravity × 0.7, enemy accuracy × 0.75 |
| 6 | Whiteout | Enemy health × 1.05, speed × 0.85 |
| 7 | Red alert | 3 more enemies at once, health × 0.75 |

With `n` = sector − 1 up to sector 4, and 3 + 0.4 × (sector − 4) after it, the
difficulty values scale like this, before the twist. In sectors 5 and 6, enemy
health is a further × 1.12:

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
| No scope | 100 | Sniper kill without looking through the scope |
| Melee | 50 | Melee kill |
| Drop kick | 100 | Melee kill while sliding or airborne |
| Grenade | 25 | Grenade kill |

Only one of the movement bonuses (wall run, sliding, vault/climb/roll, airborne)
applies to a kill.

The **combo** rises by one for each kill within 4.5 s of the last, up to ×5.

## Health and supplies

When a sector is cleared, the lit strips dance until the next one starts. Six
dances take turns: rainbow, chase, swap, heartbeat, sweep and shimmer.

At 35 health or less, the lit strips turn red and beat, and a red glow pulses
round the edge of the screen.

Health is 100. It does not regenerate. A kill returns 25; clearing a sector
restores it all.

**Armour** works as in Warzone. Walk over a plate to carry it, up to 5. Press
**F** to slot one in, which takes 1.3 s; hold F to keep going. Each plate is 50
armour and you can wear three. Armour takes bullet and grenade damage in full
until it is gone, and does nothing against falls. Firing, reloading, meleeing,
throwing or switching weapon abandons the plate going in. You start with none.

A dead enemy leaves its gun, holding the rounds it had not fired (none if it was
reloading). Walking over it adds them to your spare ammo for that weapon; a
heavy's rounds go to the rifle. It may also drop another item and an armour plate.
Grenades and armour plates lie as
themselves; health and ammo are boxes, and a dropped gun is the gun. Walk over a drop to collect it; it disappears after 25 s (60 s for ammo and guns), and you only pick it up
if you can use it. A message names what you got, or says that you are already full.

| Drop | Chance | Gives |
| --- | --- | --- |
| Health | 35%, only when you are under 60 | 35 health |
| Armour | Always from enemies who wore armour; at least every second kill otherwise | 1 plate |
| Grenade | 10% | 1 grenade |
| Gun | Every kill with rounds left (free roam only) | Its remaining rounds |
