import { CLASSES_COPY, CLASS_RESOURCE_LABEL, CLASS_ROLE_COPY } from "../../data/classes/classesCopy";
import type { SpecRole, WowClass } from "../../data/classes";
import type { ClassResource } from "../../types/classes/classDetail";
import type { ClassProficiency } from "../../types/classProficiency";

const DAMAGE_ROLES: readonly SpecRole[] = ["caster", "melee", "ranged"];

/** "Healer · Tank · DPS": each role the class's specs can fill, once. */
export function classRolesLabel(wowClass: Pick<WowClass, "specs">): string {
  const roles = wowClass.specs.map((s) => s.role);
  const parts: string[] = [];
  if (roles.includes("healer")) parts.push(CLASS_ROLE_COPY.healer);
  if (roles.includes("tank")) parts.push(CLASS_ROLE_COPY.tank);
  if (roles.some((r) => DAMAGE_ROLES.includes(r))) parts.push(CLASS_ROLE_COPY.damage);
  return parts.join(" · ");
}

export function resourceLabel(resource: ClassResource): string {
  return CLASS_RESOURCE_LABEL[resource];
}

/** "Leather, Mail (trains at level 40)". */
export function armorLabel(proficiency: ClassProficiency): string {
  const { armor, heavyArmor } = proficiency;
  if (!heavyArmor) return armor.join(", ");
  return `${[...armor, heavyArmor.type].join(", ")} ${CLASSES_COPY.trainsAt(heavyArmor.level)}`;
}

/** Every weapon type the class can learn, once, or "None". */
export function weaponsLabel({ oneHand, twoHand, ranged }: ClassProficiency): string {
  return [...new Set([...oneHand, ...twoHand, ...ranged])].join(", ") || CLASSES_COPY.noWeapons;
}

/** "Dual wield (trains at level 20)", or null for a class that never can. */
export function dualWieldLabel({ dualWieldLevel }: ClassProficiency): string | null {
  if (dualWieldLevel === null) return null;
  return dualWieldLevel > 1 ? `${CLASSES_COPY.dualWield} ${CLASSES_COPY.trainsAt(dualWieldLevel)}` : CLASSES_COPY.dualWield;
}
