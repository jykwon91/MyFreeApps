import type { GuildMemberBaseline } from "./guildMemberBaseline";
import type { GuildMemberSkill } from "./guildMemberSkill";
import type { GuildMemberTalentTree } from "./guildMemberTalentTree";

/**
 * One stored guild member (GET /api/wow/guilds/{slug}). The numbers are from
 * the member's newest stored day; null = Blizzard never sent it (never 0).
 */
export interface GuildMember {
  slug: string;
  name: string;
  surname: string;
  /** Blizzard's class name ("Warlock"); null when unknown. */
  class_name: string | null;
  level: number | null;
  item_level: number | null;
  honorable_kills: number | null;
  killing_blows: number | null;
  deaths_from_players: number | null;
  total_kills: number | null;
  total_deaths: number | null;
  /** Tracked dungeons with a final-boss kill. */
  dungeons_done: number | null;
  /** Final-boss kills added up over tracked dungeons: completed runs only. */
  dungeon_kills: number | null;
  /** The most-killed final boss's count, and its dungeon (null with no kill). */
  top_boss_kills: number | null;
  top_boss_dungeon: string | null;
  exalted_reputations: number | null;
  /**
   * What the gains boards count from: the newest stored day at least a week
   * old, else the earliest; null when there's no older day to count from.
   */
  baseline: GuildMemberBaseline | null;
  /** From the newest stored day that has professions; [] when none is stored. */
  professions: GuildMemberSkill[];
  /** Active talent trees with spent points; null when never fetched or last call failed. */
  talents: GuildMemberTalentTree[] | null;
  /** 0 = guild master; null until the roster refresh ranks the member. */
  rank: number | null;
  /** ISO time the member was last fetched from Blizzard. */
  refreshed_at: string;
  /**
   * When Blizzard's snapshot of this character was last taken (their last log-out).
   * null for characters fetched before migration 0058, or when Blizzard omitted the field.
   */
  blizzard_updated_at: string | null;
}
