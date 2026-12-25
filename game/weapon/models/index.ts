import type { WeaponId } from "../../arsenal";
import { createMaterials } from "../materials";
import type { Model } from "../types";
import { buildRifle } from "./rifle";
import { buildSmg } from "./smg";
import { buildShotgun } from "./shotgun";
import { buildSniper } from "./sniper";
import { buildPistol } from "./pistol";
import { buildMinigun } from "./minigun";

/** Builds every gun, sharing one set of materials. */
export function buildModels(): Record<WeaponId, Model> {
  const materials = createMaterials();
  return {
    rifle: buildRifle(materials),
    smg: buildSmg(materials),
    shotgun: buildShotgun(materials),
    sniper: buildSniper(materials),
    pistol: buildPistol(materials),
    minigun: buildMinigun(materials),
  };
}
