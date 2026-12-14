/**
 * Presets judged on healing. The engine has no healer flag on a preset: a test
 * holds this to the presets whose description says "a healer". A tank is any
 * other preset whose target swings back.
 */
export const HEALER_PRESET_IDS: ReadonlySet<string> = new Set([
  'holy_pal',
  'shaman_resto',
  'druid_resto',
  'priest_holy',
  'priest_disc',
]);
