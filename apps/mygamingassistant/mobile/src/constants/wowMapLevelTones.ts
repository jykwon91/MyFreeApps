import type { LevelBand } from "@mygamingassistant/api-client/wow/worldMap/levels";
import { TONE_NAME, type ToneName } from "@mygamingassistant/api-client/wow/types/shared/toneName";

/** The quest log's colours as the shared tones: red, orange, yellow, green, grey. The words say it too. */
export const LEVEL_BAND_TONE: Readonly<Record<LevelBand, ToneName>> = {
  red: TONE_NAME.danger,
  orange: TONE_NAME.warning,
  yellow: TONE_NAME.caution,
  green: TONE_NAME.success,
  grey: TONE_NAME.muted,
};
