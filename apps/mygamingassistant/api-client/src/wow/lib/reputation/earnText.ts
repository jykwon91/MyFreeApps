import { levelRange } from "../../food/recipeSources";
import type { EarnInstance } from "../../types/reputation/earnInstance";
import type { EarnKill } from "../../types/reputation/earnKill";
import type { EarnQuest } from "../../types/reputation/earnQuest";
import type { FactionEarn } from "../../types/reputation/factionEarn";
import type { PlayerFaction } from "../../types/worldMap";

/** "Underground Assault · level 20 · +500". */
export function earnQuestText(quest: EarnQuest): string {
  return `${quest.title} · level ${quest.level} · +${quest.value}`;
}

/** "Boar · level 5–7 · +10 up to Neutral · Elwynn Forest". */
export function earnKillText(kill: EarnKill): string {
  return `${kill.name} · ${levelRange([kill.levelMin, kill.levelMax])} · +${kill.value} up to ${kill.maxRank} · ${kill.spot.zoneName}`;
}

/** "Scarlet Monastery · kinds of creature: 12 · up to +10 a kill, up to Honored". */
export function earnInstanceText(instance: EarnInstance): string {
  return `${instance.name} · kinds of creature: ${instance.creatures} · up to +${instance.value} a kill, up to ${instance.maxRank}`;
}

/** The earn headings: how many there are in all for this side. */
export function earnQuestsHeading(earn: Pick<FactionEarn, "questCount">, faction: PlayerFaction): string {
  return `Quests (${earn.questCount[faction]} in all, most reputation first)`;
}

export function earnKillsHeading(earn: Pick<FactionEarn, "killCount">, faction: PlayerFaction): string {
  return `Creatures to kill (${earn.killCount[faction]} in all, most common first)`;
}
