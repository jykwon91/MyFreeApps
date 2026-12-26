import type { HoldingFormProblems } from "@mybookkeeper/api-client/types/investments/holding-form-problems";
import type { HoldingFormValues } from "@mybookkeeper/api-client/types/investments/holding-form-values";

const TEXT_FIELDS = ["name", "quantity", "price", "costBasis"] as const;

/**
 * The problems worth saying out loud: only those of a field the person has typed in, so an empty add form isn't
 * covered in errors before anything is typed, and clearing a box again still says what is missing. Save stays off
 * until there are none at all. "A ticker or a name" is said at the ticker, once either has been typed in, and a
 * missing account once anything has been typed, since its choices alone say nothing about why Save is off.
 */
export function visibleHoldingProblems(problems: HoldingFormProblems, touched: ReadonlySet<keyof HoldingFormValues>): HoldingFormProblems {
  const visible: HoldingFormProblems = {};
  if (problems.ticker && (touched.has("ticker") || touched.has("name"))) visible.ticker = problems.ticker;
  if (problems.financialAccountId && touched.size > 0) visible.financialAccountId = problems.financialAccountId;
  for (const field of TEXT_FIELDS) {
    const problem = problems[field];
    if (problem && touched.has(field)) visible[field] = problem;
  }
  return visible;
}
