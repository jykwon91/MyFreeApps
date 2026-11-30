import type { SummaryResponse } from "@mybookkeeper/api-client/types/summary/summary";
import type { HomePeriod } from "../constants/home";
import type { AnalysisScope } from "./AnalysisScope";

export interface HomeNumbersProps {
  /** The numbers to show, or undefined while none are loaded for this choice. */
  summary: SummaryResponse | undefined;
  period: HomePeriod;
  scope: AnalysisScope;
  /** A property or category filter is narrowing the numbers. */
  isFiltered: boolean;
  isFetching: boolean;
  onShowEverything: () => void;
  onRetry: () => Promise<void>;
}
