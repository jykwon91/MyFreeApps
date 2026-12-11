import {
  GUILD_TITLE_COPY,
  GUILD_TITLE_MIN_RANKED,
  GUILD_TITLE_SOURCE_ORDER,
  GUILD_TITLE_TIE_MIN,
  GUILD_TITLE_TIE_SHARE,
  GUILD_TITLES,
} from "../../data/guild/guildTitles";
import { GUILD_TITLE_TIER_STYLES } from "../../data/guild/titleTiers";
import { GUILD_MILESTONE_TIER } from "../../data/guild/guildMilestones";
import { LEADERBOARDS } from "../../data/guild/leaderboardConfig";
import { formatShortDay } from "./formatShortDay";
import { titleChallenger } from "./guildChase";
import { heldMilestones } from "./guildMilestoneHolders";
import { isGainBoard, rankBoard } from "./guildLeaderboards";
import type { GuildMember } from "../../types/guild/guildMember";
import type { GuildMilestone } from "../../types/guild/guildMilestone";
import type { GuildTitle } from "../../types/guild/guildTitle";
import type { GuildTitles } from "../../types/guild/guildTitles";
import type { LeaderboardBoard } from "../../types/guild/leaderboardBoard";
import type { SkippedGuildTitle } from "../../types/guild/skippedGuildTitle";

/** How many tied leaders a title can have before nobody gets it, for a board with this many members on it. */
export function titleTieLimit(rankedCount: number): number {
  return Math.max(GUILD_TITLE_TIE_MIN, Math.ceil(rankedCount * GUILD_TITLE_TIE_SHARE));
}

/** Whether the leaders' number earns a title at all: more than 0 (fewest deaths: any). */
export function leadersQualify(board: LeaderboardBoard, best: number): boolean {
  return board.ascending || best > 0;
}

/** The title each claimed milestone gives its holder (still on the roster): legendary, permanent, never shared. */
function milestoneTitles(milestones: readonly GuildMilestone[], members: readonly GuildMember[]): GuildTitle[] {
  return heldMilestones(milestones, members).map(({ def, member, day }) => ({
    title: def.title,
    icon: def.icon,
    earnedFor: def.earnedFor,
    tier: GUILD_MILESTONE_TIER,
    flavor: def.flavor,
    boardId: def.key,
    weekly: false,
    milestone: true,
    holders: [member],
    display: GUILD_TITLE_COPY.firstSeen(formatShortDay(day)),
    challenger: null,
  }));
}

/**
 * Every title the members hold: the milestones' first (whoever was first to reach one keeps it), then each board's
 * for its leaders (ties share it), rarest first; and the board titles skipped because too many (or all) tied.
 */
export function awardGuildTitles(members: readonly GuildMember[], milestones: readonly GuildMilestone[]): GuildTitles {
  const awarded: { title: GuildTitle; order: number }[] = [];
  const skipped: SkippedGuildTitle[] = [];
  for (const board of LEADERBOARDS) {
    const def = GUILD_TITLES[board.id];
    if (!def) continue;
    const ranked = rankBoard(members, board);
    if (ranked.length < GUILD_TITLE_MIN_RANKED) continue;
    const leaders = ranked.filter((e) => e.rank === 1);
    if (!leadersQualify(board, leaders[0].value)) continue;
    // Nobody leads when everyone on the board is tied, or when a crowd is.
    if (leaders.length === ranked.length || leaders.length > titleTieLimit(ranked.length)) {
      skipped.push({ title: def.title, earnedFor: def.earnedFor });
      continue;
    }
    awarded.push({
      title: {
        ...def,
        boardId: board.id,
        weekly: isGainBoard(board),
        milestone: false,
        holders: leaders.map((e) => e.member),
        display: leaders[0].display,
        challenger: titleChallenger(ranked),
      },
      order: GUILD_TITLE_SOURCE_ORDER[board.source.kind],
    });
  }
  // Rarest first; a stable sort keeps the board order within each kind.
  const boardTitles = awarded
    .sort((a, b) => GUILD_TITLE_TIER_STYLES[b.title.tier].rank - GUILD_TITLE_TIER_STYLES[a.title.tier].rank || a.order - b.order)
    .map((a) => a.title);
  // Milestones lead: they're permanent and nobody can take them, so they outrank any board title.
  const ordered = [...milestoneTitles(milestones, members), ...boardTitles];
  const bySlug = new Map<string, GuildTitle[]>();
  for (const title of ordered) {
    for (const holder of title.holders) bySlug.set(holder.slug, [...(bySlug.get(holder.slug) ?? []), title]);
  }
  return { awarded: ordered, skipped, bySlug };
}
