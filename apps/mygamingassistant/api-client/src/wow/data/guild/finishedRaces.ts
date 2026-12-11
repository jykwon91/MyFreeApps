import type { FinishedRace } from "../../types/guild/finishedRace";

/**
 * Races the guild has finished, newest first, shown on the Home tab's Firsts showcase. The Level board retired once
 * the guild reached the cap, so its winner lives here. ``day`` stays null unless a stored date proves it: nothing
 * records when the first member hit 60 (the daily metrics only say which days a member was looked up). Everything
 * else everyone reaches in the end is a milestone the site records itself (``guildMilestones.ts``).
 */
export const FINISHED_RACES: readonly FinishedRace[] = [
  {
    id: "race-to-60",
    title: "Race to 60",
    achievement: "first to level 60",
    winner: { slug: "ozrix-forever", name: "Ozrix", surname: "Forever", class_name: "Mage" },
    day: null,
  },
];
