import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';

export type PresetChoice =
  | {
      readonly ok: true;
      readonly presetId: string;
      readonly profile: CharacterProfile;
      /** The talents to simulate: the member's, or the preset's when they have spent none. */
      readonly talents: Readonly<Record<string, number>>;
      /** What simulating the member from this preset takes for granted that their sheet doesn't say. */
      readonly assumptions: readonly string[];
    }
  | { readonly ok: false; readonly reasons: readonly string[] };
