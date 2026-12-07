import type { StandingToneName } from "@mygamingassistant/api-client/wow/types/character/standingToneName";
import { TONE_NAME } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import type { ProgressBarProps } from "@platform/mobile";

/** A standing's bar, the nearest the progress bar has to each standing's colour: red for Hated and Hostile as on the website, and the standing's word says the rest. */
export const STANDING_BAR_TONE: Readonly<Record<StandingToneName, NonNullable<ProgressBarProps["tone"]>>> = {
  [TONE_NAME.success]: "success",
  [TONE_NAME.danger]: "danger",
  [TONE_NAME.warning]: "warning",
  [TONE_NAME.caution]: "warning",
};
