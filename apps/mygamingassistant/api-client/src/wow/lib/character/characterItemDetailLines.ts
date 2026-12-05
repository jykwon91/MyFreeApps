import { CHARACTER_COPY } from "../../data/character/characterCopy";
import type { CharacterItem } from "../../types/character/characterItem";
import type { CharacterItemDetailKind } from "../../types/character/characterItemDetailKind";
import type { CharacterItemDetailLine } from "../../types/character/characterItemDetailLine";
import { knownItemLevel } from "./knownItemLevel";

function lines(key: string, texts: readonly (string | null)[], kind: CharacterItemDetailKind = "plain"): CharacterItemDetailLine[] {
  return texts.filter((text): text is string => Boolean(text)).map((text, i) => ({ key: `${key}-${i}`, text, kind }));
}

function weaponLines({ weapon }: CharacterItem): CharacterItemDetailLine[] {
  if (!weapon) return [];
  const damage: CharacterItemDetailLine = { key: "damage", text: weapon.damage, kind: "plain", aside: weapon.speed ?? undefined };
  return [damage, ...lines("dps", [weapon.dps])];
}

/** The rest of the item's in-game tooltip, in the game's order: binding, type, damage, spells, set, requirements, flavour text. */
export function characterItemDetailLines(item: CharacterItem): CharacterItemDetailLine[] {
  const type = [item.inventory_type_name, item.subclass_name].filter(Boolean).join(" · ");
  const level = knownItemLevel(item.item_level);
  return [
    ...lines("binding", [item.binding]),
    ...lines("type", [type]),
    ...weaponLines(item),
    ...lines("armor", [item.armor]),
    ...lines("enchantment", item.enchantments, "bonus"),
    ...lines("spell", item.spells, "bonus"),
    ...lines("set", [item.set_name], "highlight"),
    ...lines("requirement", item.requirements),
    ...lines("durability", [item.durability], item.durability_low ? "highlight" : "plain"),
    ...lines("level", [level === null ? null : CHARACTER_COPY.itemLevelLine(level)], "muted"),
    ...lines("description", [item.description ? `“${item.description}”` : null], "flavour"),
  ];
}
