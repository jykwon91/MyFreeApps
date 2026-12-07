import { TONE_NAME, type ToneName } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import type { ChipTone } from "@platform/mobile";

/** What the shared code's tones come to as a Chip: the nearest the chip has, its words saying the rest. */
export const TONE_CHIP: Readonly<Record<ToneName, ChipTone>> = {
  [TONE_NAME.danger]: "danger",
  [TONE_NAME.warning]: "warning",
  [TONE_NAME.caution]: "warning",
  [TONE_NAME.success]: "success",
  [TONE_NAME.muted]: "neutral",
};
