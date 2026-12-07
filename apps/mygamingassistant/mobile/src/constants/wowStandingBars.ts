import type { StandingToneName } from "@mygamingassistant/api-client/wow/types/character/standingToneName";
import { TONE_NAME } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import type { ProgressBarProps } from "@platform/mobile";

/** A standing's bar: the progress bar has no red, so every standing short of green is its warning colour. The standing's word says the rest. */
export const STANDING_BAR_TONE: Readonly<Record<StandingToneName, NonNullable<ProgressBarProps["tone"]>>> = {
  [TONE_NAME.success]: "success",
  [TONE_NAME.danger]: "warning",
  [TONE_NAME.warning]: "warning",
  [TONE_NAME.caution]: "warning",
};
