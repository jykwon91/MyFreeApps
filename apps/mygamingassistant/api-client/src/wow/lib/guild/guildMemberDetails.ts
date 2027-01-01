import { knownItemLevel } from "../character/knownItemLevel";
import { rankLabel } from "./guildMembers";
import type { GuildMember } from "../../types/guild/guildMember";

/** A roster card's second line, "Level 60 · Warlock · item level 66 · Rank 2": whatever Blizzard sent, in that order. */
export function memberDetailLine(member: GuildMember): string {
  const level = member.level === null ? null : `Level ${member.level}`;
  const known = knownItemLevel(member.item_level);
  const itemLevel = known === null ? null : `item level ${known}`;
  return [level, member.class_name, itemLevel, rankLabel(member.rank)].filter((d): d is string => Boolean(d)).join(" · ");
}
