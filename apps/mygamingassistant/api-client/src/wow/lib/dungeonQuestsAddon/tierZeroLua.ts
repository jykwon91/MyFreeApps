import tierZeroSets from "../../data/dungeonQuestsAddon/tierZeroSets.json";
import { luaString } from "../auctionHouse/luaString";
import type { TierZeroPiece } from "../../types/dungeonQuestsAddon/tierZeroPiece";
import type { TierZeroSet } from "../../types/dungeonQuestsAddon/tierZeroSet";

function pieceLua(p: TierZeroPiece): string {
  const bound = p.bindOnEquip ? ", bindOnEquip = true" : "";
  return `    {id = ${p.id}, name = ${luaString(p.name)}, slot = ${luaString(p.slot)}${bound}, upgrades = {${p.upgrades.join(", ")}}},`;
}

/** `MGADungeonQuestsTierZeroData[class]`: each class's Tier 0 set, which TierZero.lua marks in the journal. */
export function tierZeroLua(): string[] {
  return [
    "MGADungeonQuestsTierZeroData = {",
    ...(tierZeroSets.sets as readonly TierZeroSet[]).flatMap((set) => [
      `  ${set.class} = {name = ${luaString(set.name)}, upgradeName = ${luaString(set.upgradeName)}, pieces = {`,
      ...set.pieces.map(pieceLua),
      "  }},",
    ]),
    "}",
  ];
}
