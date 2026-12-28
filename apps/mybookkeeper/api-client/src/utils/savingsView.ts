import { SAVINGS_CATEGORIES } from "../constants/savings";
import { SAVINGS_MESSAGES as MSG } from "../constants/savingsMessages";
import type { SavingsCardDetails } from "../types/savings/savings-card-details";
import type { SavingsCategory } from "../types/savings/savings-category";
import type { SavingsIdea } from "../types/savings/savings-idea";
import type { SavingsOverview } from "../types/savings/savings-overview";
import type { SavingsRunNotice } from "../types/savings/savings-run-notice";
import type { SavingsTerm } from "../types/savings/savings-term";
import { formatSavingsTime, formatWholeDollars } from "./savingsFormat";

const NOT_CONFIGURED = "not_configured";

/** When research last ran, or "Not yet". */
export function lastResearchedText(overview: SavingsOverview): string {
  return overview.last_researched_at === null ? MSG.never : formatSavingsTime(overview.last_researched_at);
}

/** When research runs next: after the run going now, "Not yet" when nothing is scheduled, else the time. */
export function nextResearchText(overview: SavingsOverview): string {
  if (overview.run_in_progress) return MSG.whileRunning;
  if (overview.next_research_due_at === null) return MSG.never;
  return formatSavingsTime(overview.next_research_due_at);
}

/** How many "Research now" runs are left today, or when they come back once they are used up. */
export function runsLeftText(overview: SavingsOverview): string {
  if (overview.manual_runs_left === 0 && overview.next_manual_run_at !== null) {
    return MSG.limitReached(formatSavingsTime(overview.next_manual_run_at));
  }
  return MSG.runsLeft(overview.manual_runs_left, overview.manual_run_limit);
}

/** Why the list is empty, in words that fit who is looking: only someone who can write can press Research now. */
export function savingsEmptyMessage(overview: SavingsOverview, canWrite: boolean): string {
  if (overview.last_researched_at !== null) return MSG.emptyAll;
  return canWrite ? MSG.emptyFirstRun : MSG.emptyFirstRunViewer;
}

/** The categories that have an idea, in the order the server defines them. */
export function presentSavingsCategories(ideas: readonly SavingsIdea[]): SavingsCategory[] {
  const present = new Set(ideas.map((idea) => idea.category));
  return SAVINGS_CATEGORIES.filter((key) => present.has(key));
}

/** The ideas in one category, or all of them for `null`, keeping the server's biggest-saving-first order. */
export function ideasInSavingsCategory(ideas: readonly SavingsIdea[], category: SavingsCategory | null): SavingsIdea[] {
  return category === null ? [...ideas] : ideas.filter((idea) => idea.category === category);
}

/** A banner's worth of news about the research run: it is going, or the last one failed. Null otherwise. */
export function savingsRunNotice(overview: Pick<SavingsOverview, "run_in_progress" | "latest_run">): SavingsRunNotice | null {
  if (overview.run_in_progress) return { kind: "running", message: MSG.runningBanner };
  if (overview.latest_run?.status !== "failed") return null;
  return { kind: "failed", message: overview.latest_run.error_type === NOT_CONFIGURED ? MSG.notConfigured : MSG.lastRunFailed };
}

function minimumSpendText(details: SavingsCardDetails): string | null {
  if (details.minimum_spend_dollars === null) return null;
  const amount = formatWholeDollars(details.minimum_spend_dollars);
  if (details.spend_window_months === null) return amount;
  return `${amount} ${MSG.spendWithin(details.spend_window_months)}`;
}

function dollarsOrNull(dollars: number | null): string | null {
  return dollars === null ? null : formatWholeDollars(dollars);
}

/** A credit card offer's terms, in reading order; any the research didn't find are left out. */
export function savingsCardTerms(details: SavingsCardDetails): SavingsTerm[] {
  const candidates: Array<{ label: string; value: string | null }> = [
    { label: MSG.signUpBonus, value: details.sign_up_bonus },
    { label: MSG.minimumSpend, value: minimumSpendText(details) },
    { label: MSG.annualFee, value: dollarsOrNull(details.annual_fee_dollars) },
    { label: MSG.firstYearValue, value: dollarsOrNull(details.first_year_value_dollars) },
    { label: MSG.creditImpact, value: details.credit_impact },
  ];
  return candidates.filter((term): term is SavingsTerm => term.value !== null && term.value !== "");
}
