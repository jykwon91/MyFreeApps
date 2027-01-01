import { describe, expect, it } from "vitest";
import { SAVINGS_MESSAGES as MSG } from "../constants/savingsMessages";
import type { SavingsIdea } from "../types/savings/savings-idea";
import type { SavingsOverview } from "../types/savings/savings-overview";
import type { SavingsRun } from "../types/savings/savings-run";
import {
  ideasInSavingsCategory,
  lastResearchedText,
  nextResearchText,
  presentSavingsCategories,
  runsLeftText,
  savingsCardTerms,
  savingsEmptyMessage,
  savingsRunNotice,
} from "../utils/savingsView";

function overview(overrides: Partial<SavingsOverview> = {}): SavingsOverview {
  return {
    research_enabled: true,
    total_savings_low_cents: 0,
    total_savings_high_cents: 0,
    last_researched_at: "2026-11-27T12:00:00",
    next_research_due_at: "2026-11-28T12:00:00",
    run_in_progress: false,
    latest_run: null,
    manual_runs_left: 2,
    manual_run_limit: 3,
    next_manual_run_at: null,
    ideas: [],
    ...overrides,
  };
}

function idea(id: string, category: SavingsIdea["category"]): SavingsIdea {
  return {
    id, category, title: `Test idea ${id}`, savings_low_cents: 10_000, savings_high_cents: 20_000, effort: "low",
    why_it_fits: "Test reason.", steps: [], source_urls: [], card_details: null, expires_on: null, status: "open",
    last_confirmed_at: "2026-11-27T12:00:00",
  };
}

function run(overrides: Partial<SavingsRun>): SavingsRun {
  return { id: "r1", trigger: "manual", status: "failed", started_at: "2026-11-27T12:00:00", finished_at: null, error_type: null, ideas_found: 0, ...overrides };
}

describe("lastResearchedText and nextResearchText", () => {
  it("says Not yet when research never ran or nothing is scheduled", () => {
    expect(lastResearchedText(overview({ last_researched_at: null }))).toBe(MSG.never);
    expect(nextResearchText(overview({ next_research_due_at: null }))).toBe(MSG.never);
  });

  it("formats the times in the viewer's zone", () => {
    expect(lastResearchedText(overview())).toBe("Nov 27, 12:00 PM");
    expect(nextResearchText(overview())).toBe("Nov 28, 12:00 PM");
  });

  it("says after this run while one is going, whatever the due time was", () => {
    expect(nextResearchText(overview({ run_in_progress: true }))).toBe(MSG.whileRunning);
  });
});

describe("runsLeftText", () => {
  it("counts the runs left", () => {
    expect(runsLeftText(overview())).toBe(MSG.runsLeft(2, 3));
  });

  it("says when the runs come back once they are used up", () => {
    expect(runsLeftText(overview({ manual_runs_left: 0, next_manual_run_at: "2026-11-28T09:30:00" }))).toBe(MSG.limitReached("Nov 28, 9:30 AM"));
  });

  it("keeps counting while runs are left, whatever return time the server sent", () => {
    expect(runsLeftText(overview({ manual_runs_left: 1, next_manual_run_at: "2026-11-28T09:30:00" }))).toBe(MSG.runsLeft(1, 3));
  });

  it("falls back to the count when none are left but no return time is known", () => {
    expect(runsLeftText(overview({ manual_runs_left: 0 }))).toBe(MSG.runsLeft(0, 3));
  });
});

describe("savingsEmptyMessage", () => {
  it("says research ran and found nothing once it has run", () => {
    expect(savingsEmptyMessage(overview(), true)).toBe(MSG.emptyAll);
    expect(savingsEmptyMessage(overview(), false)).toBe(MSG.emptyAll);
  });

  it("points someone who can write at Research now before the first run, and a viewer at waiting", () => {
    const first = overview({ last_researched_at: null });
    expect(savingsEmptyMessage(first, true)).toBe(MSG.emptyFirstRun);
    expect(savingsEmptyMessage(first, false)).toBe(MSG.emptyFirstRunViewer);
  });
});

describe("categories", () => {
  const ideas = [idea("a", "insurance"), idea("b", "credit_card"), idea("c", "insurance")];

  it("lists only the categories with an idea, in the server's order, once each", () => {
    expect(presentSavingsCategories(ideas)).toEqual(["credit_card", "insurance"]);
  });

  it("filters to one category and keeps the order, or returns every idea for null", () => {
    expect(ideasInSavingsCategory(ideas, "insurance").map((i) => i.id)).toEqual(["a", "c"]);
    expect(ideasInSavingsCategory(ideas, null).map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(ideasInSavingsCategory(ideas, "mortgage")).toEqual([]);
  });
});

describe("savingsRunNotice", () => {
  it("reports a run going, even when the run before it failed", () => {
    expect(savingsRunNotice({ run_in_progress: true, latest_run: run({}) })).toEqual({ kind: "running", message: MSG.runningBanner });
  });

  it("reports a failed last run, and names a server that isn't set up", () => {
    expect(savingsRunNotice({ run_in_progress: false, latest_run: run({}) })).toEqual({ kind: "failed", message: MSG.lastRunFailed });
    expect(savingsRunNotice({ run_in_progress: false, latest_run: run({ error_type: "not_configured" }) })).toEqual({ kind: "failed", message: MSG.notConfigured });
  });

  it("says nothing for a finished or missing run", () => {
    expect(savingsRunNotice({ run_in_progress: false, latest_run: run({ status: "succeeded" }) })).toBeNull();
    expect(savingsRunNotice({ run_in_progress: false, latest_run: null })).toBeNull();
  });
});

describe("savingsCardTerms", () => {
  it("lists every term found, with the spend window and whole-dollar amounts", () => {
    expect(
      savingsCardTerms({ sign_up_bonus: "60,000 points", minimum_spend_dollars: 4000, spend_window_months: 3, annual_fee_dollars: 95, first_year_value_dollars: 1200, credit_impact: "Hard inquiry" }),
    ).toEqual([
      { label: MSG.signUpBonus, value: "60,000 points" },
      { label: MSG.minimumSpend, value: "$4,000 within 3 months" },
      { label: MSG.annualFee, value: "$95" },
      { label: MSG.firstYearValue, value: "$1,200" },
      { label: MSG.creditImpact, value: "Hard inquiry" },
    ]);
  });

  it("leaves out what is unknown or blank, and shows a $0 fee", () => {
    expect(
      savingsCardTerms({ sign_up_bonus: "", minimum_spend_dollars: 500, spend_window_months: null, annual_fee_dollars: 0, first_year_value_dollars: null, credit_impact: null }),
    ).toEqual([
      { label: MSG.minimumSpend, value: "$500" },
      { label: MSG.annualFee, value: "$0" },
    ]);
  });

  it("says a one-month window in the singular", () => {
    const [, spend] = savingsCardTerms({ sign_up_bonus: "x", minimum_spend_dollars: 1000, spend_window_months: 1, annual_fee_dollars: null, first_year_value_dollars: null, credit_impact: null });
    expect(spend?.value).toBe("$1,000 within 1 month");
  });
});
