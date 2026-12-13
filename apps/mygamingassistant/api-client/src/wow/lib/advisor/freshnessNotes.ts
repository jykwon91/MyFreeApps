/** The freshness lines the advisor page shows, each saying when its data is too old to trust. Pure. */
import { BAGS_STALE_HOURS } from "../../data/advisor/advisorConfig";
import { pricesAreOld } from "../../prices/priceFreshness";
import { relativeTime } from "../serverStatusTime";
import type { AdvisorFreshness } from "../../types/advisor/advisorFreshness";
import type { FreshnessNote } from "../../types/advisor/freshnessNote";

const MS_PER_HOUR = 3_600_000;

function characterNote({ lastLogin, now }: AdvisorFreshness): FreshnessNote {
  const text = lastLogin ? `Your last log out, ${relativeTime(lastLogin, now)}.` : "Blizzard didn't say when you last logged out.";
  return { id: "character", label: "Gear, quests, skills", text, stale: lastLogin === null };
}

function pricesNote({ pricesAt, now }: AdvisorFreshness): FreshnessNote {
  if (pricesAt === null) return { id: "prices", label: "Auction prices", text: "Not available.", stale: true };
  const old = pricesAreOld(pricesAt, now);
  return { id: "prices", label: "Auction prices", text: `Taken ${relativeTime(pricesAt, now)}.${old ? " Old: check the price before you act." : ""}`, stale: old };
}

function bagsNote({ bagsAt, lastLogin, now }: AdvisorFreshness): FreshnessNote {
  const label = "Bags and bank";
  if (bagsAt === null) return { id: "bags", label, text: "Not uploaded yet.", stale: true };
  const saved = `Your Syndicator file, saved ${relativeTime(new Date(bagsAt).toISOString(), now)}.`;
  // Blizzard's time and the file's both move at log out; an hour covers the gap between the two writes.
  if (lastLogin !== null && Date.parse(lastLogin) - bagsAt > MS_PER_HOUR) {
    return { id: "bags", label, text: `${saved} You've played since: upload it again.`, stale: true };
  }
  const old = now - bagsAt > BAGS_STALE_HOURS * MS_PER_HOUR;
  return { id: "bags", label, text: old ? `${saved} Upload it again if you've played since.` : saved, stale: old };
}

export function freshnessNotes(freshness: AdvisorFreshness): FreshnessNote[] {
  const notes = [characterNote(freshness), pricesNote(freshness), bagsNote(freshness)];
  if (freshness.logAt !== null) {
    const saved = relativeTime(new Date(freshness.logAt).toISOString(), freshness.now);
    notes.push({ id: "log", label: "Craft cooldowns", text: `Your MGA Professions file, saved ${saved}.`, stale: false });
  }
  return notes;
}
