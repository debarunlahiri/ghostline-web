/** What changed in each version, newest first. CHANGELOG.md says the same. */
export const PATCH_NOTES = [
  {
    version: "0.2.1",
    date: "26 December 2026",
    sections: [
      {
        title: "Added",
        items: [
          "A second free roam map, the Dockyard: a harbour with a moored freighter, cranes, a rail line, lorries and a warehouse, with its own best scores.",
          "Touch controls, so phones and tablets can play.",
          "Dead enemies leave their gun, holding the ammo they had not fired.",
          "A NO SCOPE bonus for sniper kills from the hip, which is now more accurate.",
        ],
      },
      {
        title: "Enemies",
        items: [
          "They sprint for cover when hit or reloading, then pop up to shoot.",
          "They pick places to fight from, spread out and come at your sides.",
          "They keep clear of walls, blocks and ledge edges.",
          "They run for cover when your sniper scope is on them.",
        ],
      },
      {
        title: "Changed",
        items: [
          "Pickup messages name the weapon, plate or grenade and show how many you carry.",
          "Dropped guns replace the ammo box that refilled every weapon.",
          "More detailed weapon icons.",
          "A heavier minigun: six fat barrels carried at the waist, a faster stream, more shake and a roaring sound.",
          "Smoother walking and running: longer strides, hips that turn into the direction of travel, and a gun that bobs in step.",
          "The shotgun has its own crosshair: four corners round a small square.",
          "New grenade and armour plate icons, and matching shapes for the ones dropped on the ground.",
          "Every gun redrawn with rounded, more detailed parts.",
          "The rifle has a slim red dot sight, and the ammo counter hides while you aim.",
          "A new sniper scope with range marks.",
          "Your gun now moves with you: strafing, jumping, crouching and breathing.",
          "Slower bullets with more drop, so you lead and aim high.",
          "Slim, brief tracers, with a faint smoke trail behind sniper rounds.",
          "Scoped sniper shots go exactly where you aim, before drop.",
        ],
      },
      {
        title: "Fixed",
        items: [
          "The menu no longer drops down while a dialog is open.",
        ],
      },
    ],
  },
  {
    version: "0.2.0",
    date: "25 December 2026",
    sections: [
      {
        title: "Added",
        items: [
          "Settings dialog with tabs: graphics, display, mouse, controls, crosshair and audio.",
          "Graphics options: quality, shadows, glow, effects detail, field of view, brightness and an FPS counter.",
          "Rebindable controls, saved between visits.",
          "Seven sector themes, lights that dance when a sector clears and a red heartbeat at low health.",
          "Prone, with a toggle or hold option.",
          "Warzone-style armour: carry plates, press F to insert them, with a hand animation.",
          "Armour on tougher enemies, shown with blue damage numbers and a break effect.",
          "Damage numbers, clearer hit markers and a readout of what a grenade took from you.",
          "Rifle and sniper rounds pierce through enemies.",
          "Grenade throw arc: hold G to aim, release to throw.",
          "Auto reload option.",
          "Scores and other large numbers have commas.",
          "Enemies dance at the finale: moonwalk, breakdance, headspin, robot, floss and more.",
          "Sector 10 plays one of four songs, shuffled.",
          "A separate music volume setting.",
          "Cleared-sector lights sweep across the view, left to right and back.",
          "A grenade launcher for the juggernaut suit in sector 10: press T.",
          "Sector 9 is a juggernaut boss fight: bomb suit, minigun, grenade volleys, a ground slam, a rage phase and supply drops.",
          "In sector 10 you become the juggernaut and take on a horde.",
          "Clearing sector 10 sets off a disco show with fireworks on the beat of a song, after a cleared transition, then a congratulations screen that shares a result card and link.",
          "Font Awesome icons and combo animations.",
        ],
      },
      {
        title: "Enemies",
        items: [
          "Every tactic from sector 1: cover, dodge, slide, jump and climb.",
          "They lean out from cover, hold fire when the gun is blocked and fall back when badly hurt.",
          "They crouch or go prone, and take careful aim at a player who is low and slow.",
          "They learn your movement and favourite peek side during a round.",
        ],
      },
      {
        title: "Balance",
        items: [
          "Sectors 5 and 6 rebalanced to be less punishing.",
          "A tighter first shot, faster recoil recovery and steadier aiming.",
        ],
      },
      {
        title: "Fixed",
        items: [
          "Windows and Linux: walk is on B so it cannot close the tab, and Alt and Ctrl shortcuts no longer interrupt a fight.",
          "Menus, settings and the in-game display fit small and short windows better.",
          "Bullets no longer get through the edges of boxes and cover, yours or theirs.",
          "The field of view slider now works on narrow windows.",
          "Night raid is easier to see.",
          "The view is steadier while scoped.",
          "Sidestepping legs no longer cross, and death animations are corrected.",
          "A refused pickup now says why.",
        ],
      },
      {
        title: "Under the hood",
        items: [
          "The largest files are split into smaller folders.",
        ],
      },
    ],
  },
];

export const VERSION = PATCH_NOTES[0].version;
