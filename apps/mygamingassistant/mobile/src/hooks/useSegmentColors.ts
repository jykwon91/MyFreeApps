import type { SegmentStatus } from "@mygamingassistant/api-client/wow/types/serverStatus/segmentStatus";
import { useTheme } from "@platform/mobile";

/** The timeline's colours in the current theme. The legend repeats them with words. */
export function useSegmentColors(): Readonly<Record<SegmentStatus, string>> {
  const { colors } = useTheme();
  return { up: colors.chartPositive, down: colors.chartNegative, unknown: colors.inputBorder };
}
