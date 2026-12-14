import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';

/** A member's profile, or every reason there can't be one. Never a profile with inputs left out. */
export type MemberProfileResult =
  | {
      readonly ok: true;
      readonly slug: string;
      readonly presetId: string;
      readonly profile: CharacterProfile;
      /** What the profile takes for granted that the member's sheet doesn't say. */
      readonly assumptions: readonly string[];
    }
  | { readonly ok: false; readonly slug: string; readonly reasons: readonly string[] };
