import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';

export type PresetChoice =
  | { readonly ok: true; readonly presetId: string; readonly profile: CharacterProfile }
  | { readonly ok: false; readonly reasons: readonly string[] };
