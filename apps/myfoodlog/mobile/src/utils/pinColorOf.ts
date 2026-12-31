import type { ListState } from "@myfoodlog/api-client/types/place/list-state";

interface PinPalette {
  chartPositive: string;
  chartNegative: string;
  inputBorder: string;
}

/** Green for go back, red for skip, grey for a place on neither list. */
export function pinColorOf(listState: ListState | null, palette: PinPalette): string {
  if (listState === "go_back") return palette.chartPositive;
  if (listState === "skip") return palette.chartNegative;
  return palette.inputBorder;
}
