import { MAX_LEVEL } from "../levelCap";
import type { GuildUnlistedReason } from "../../types/guild/guildUnlistedReason";
import type { GuildBannerStyle } from "../../types/guild/guildBannerStyle";

/** The banner is a dark, saturated field in both themes (white text on it is 4.5:1 or better). */
export const GUILD_BANNER_STYLES: Readonly<Record<string, GuildBannerStyle>> = {
  alliance: { gradient: "from-[#0b2a6b] via-[#1d4ed8] to-[#0b1d4d]", color: "#1d4ed8", emblem: "Shield" },
  horde: { gradient: "from-[#5c0a0a] via-[#b91c1c] to-[#2b0505]", color: "#b91c1c", emblem: "Flag" },
};
export const GUILD_BANNER_FALLBACK: GuildBannerStyle = { gradient: "from-slate-800 via-slate-700 to-slate-900", color: "#334155", emblem: "Shield" };

export const GUILD_BANNER_COPY = {
  sectionLabel: "Guild",
  totalsLabel: "Guild totals",
  master: "Guild master",
  shown: (shown: number, rosterSize: number) => `${shown} of ${rosterSize} members shown`,
  honorableKills: "honorable kills",
  dungeonsCompleted: "dungeons completed",
  atCap: (atCap: number, members: number) => `${atCap} of ${members} at level ${MAX_LEVEL}`,
  rosterUpdated: (stale: boolean) => `Roster ${stale ? "last " : ""}updated`,
  missing: (count: number) =>
    `${count} ${count === 1 ? "member isn't" : "members aren't"} listed.`,
  unlistedSummary: "Who are they?",
  unlistedLevel: (level: number) => `Level ${level}`,
  unlistedUnreadable: "Unreadable entry",
  unlistedReason: {
    no_profile: "We have no profile for them yet",
    profile_elsewhere: "Their profile doesn't list this guild",
    unreadable_rank: "Blizzard's entry has no usable rank",
    unreadable: "Blizzard's entry has no character",
    listed_twice: "Listed twice by Blizzard",
  } satisfies Record<GuildUnlistedReason, string>,
  unlistedAsOf: "Name, level and rank are from Blizzard's roster as of",
  stale:
    "The roster refreshes every hour while someone keeps looking up its members. Look one up on Your character to start it again.",
  refreshExplainer: "Refresh pulls Blizzard's latest copy, which only updates when a character logs out.",
} as const;
