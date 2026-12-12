import { GUILD_FIRST_NEW_DAYS, GUILD_MILESTONES } from "../../data/guild/guildMilestones";
import { heldMilestones } from "./guildMilestoneHolders";
import type { FinishedRace } from "../../types/guild/finishedRace";
import type { GuildFirst } from "../../types/guild/guildFirst";
import type { GuildFirsts } from "../../types/guild/guildFirsts";
import type { GuildMember } from "../../types/guild/guildMember";
import type { GuildMilestone } from "../../types/guild/guildMilestone";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether a stored UTC day ("2026-12-10") is within the last `GUILD_FIRST_NEW_DAYS` days of `now`; false without a day. */
export function isNewFirst(day: string | null, now: Date): boolean {
  if (day === null) return false;
  const age = now.getTime() - new Date(`${day}T00:00:00Z`).getTime();
  return age < GUILD_FIRST_NEW_DAYS * DAY_MS;
}

function raceFirst(race: FinishedRace, now: Date): GuildFirst {
  return {
    id: race.id, title: race.title, icon: "Flag", earnedFor: race.achievement, flavor: null, holder: race.winner,
    day: race.day, isNew: isNewFirst(race.day, now),
  };
}

/** Whether any first on the showcase was earned within the last `GUILD_FIRST_NEW_DAYS` days. */
export function anyNewFirst(
  milestones: readonly GuildMilestone[],
  members: readonly GuildMember[],
  races: readonly FinishedRace[],
  now: Date,
): boolean {
  return guildFirsts(milestones, members, races, now).claimed.some((first) => first.isNew);
}

/**
 * The Firsts showcase: milestones whose holders are on the roster, newest first, then the finished races; and the
 * milestone goals nobody has claimed. A claim whose holder left the guild still counts as claimed, so its goal is
 * never offered as "up for grabs" again.
 */
export function guildFirsts(
  milestones: readonly GuildMilestone[],
  members: readonly GuildMember[],
  races: readonly FinishedRace[],
  now: Date,
): GuildFirsts {
  const held = heldMilestones(milestones, members)
    .map(({ def, member, day }): GuildFirst => ({
      id: def.key, title: def.title, icon: def.icon, earnedFor: def.earnedFor, flavor: def.flavor, holder: member, day,
      isNew: isNewFirst(day, now),
    }))
    // Newest first; a stable sort keeps the milestones' own order within a day.
    .sort((a, b) => (b.day ?? "").localeCompare(a.day ?? ""));
  const claimed = new Set(milestones.map((m) => m.key));
  return {
    claimed: [...held, ...races.map((race) => raceFirst(race, now))],
    unclaimed: GUILD_MILESTONES.filter((def) => !claimed.has(def.key)).map((def) => def.goal),
  };
}
