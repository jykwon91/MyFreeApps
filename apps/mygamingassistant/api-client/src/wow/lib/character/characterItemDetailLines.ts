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

/** "Feet" with "Cloth" at the other end, as the game prints it. */
function typeLines({ inventory_type_name, subclass_name }: CharacterItem): CharacterItemDetailLine[] {
  if (!inventory_type_name) return lines("type", [subclass_name]);
  return [{ key: "type", text: inventory_type_name, kind: "plain", aside: subclass_name ?? undefined }];
}

function addedLines(item: CharacterItem): CharacterItemDetailLine[] {
  return [...lines("enchantment", item.enchantments, "bonus"), ...lines("spell", item.spells, "bonus")];
}

function closingLines(item: CharacterItem, level: number | null): CharacterItemDetailLine[] {
  return [
    ...lines("set", [item.set_name], "highlight"),
    ...lines("requirement", item.requirements),
    ...lines("durability", [item.durability], item.durability_low ? "highlight" : "plain"),
    ...lines("level", [level === null ? null : CHARACTER_COPY.itemLevelLine(level)], "muted"),
    ...lines("description", [item.description ? `“${item.description}”` : null], "flavour"),
  ];
}

/** The rest of the item's in-game tooltip, in the game's order: binding, type, damage, spells, set, requirements, flavour text. */
export function characterItemDetailLines(item: CharacterItem): CharacterItemDetailLine[] {
  const type = [item.inventory_type_name, item.subclass_name].filter(Boolean).join(" · ");
  return [
    ...lines("binding", [item.binding]),
    ...lines("type", [type]),
    ...weaponLines(item),
    ...lines("armor", [item.armor]),
    ...addedLines(item),
    ...closingLines(item, knownItemLevel(item.item_level)),
  ];
}

/** What a gear card always shows, one line each, as the game's tooltip stacks them: through the stats and "Equip:" effects. */
export function characterItemStatLines(item: CharacterItem): CharacterItemDetailLine[] {
  return [
    ...lines("binding", [item.binding]),
    ...typeLines(item),
    ...weaponLines(item),
    ...lines("armor", [item.armor]),
    ...item.stats.map((stat, i): CharacterItemDetailLine => ({ key: `stat-${i}`, text: stat.text, kind: stat.equip_bonus ? "bonus" : "plain" })),
    ...addedLines(item),
  ];
}

/** What a gear card keeps in its dropdown. The item level is left out: the card's title line says it. */
export function characterItemExtraLines(item: CharacterItem): CharacterItemDetailLine[] {
  return closingLines(item, null);
}
