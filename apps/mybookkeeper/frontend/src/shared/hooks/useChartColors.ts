import { CHART_COLORS } from "@platform/core/constants/chartColors";
import { useThemeMode } from "./useThemeMode";

/** Revenue, expense and loan-payment colours for the current light or dark theme. */
export function useChartColors(): (typeof CHART_COLORS)[keyof typeof CHART_COLORS] {
  return CHART_COLORS[useThemeMode()];
}
