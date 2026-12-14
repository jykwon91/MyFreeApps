import { PROFILE_PRESETS, type ProfilePreset } from '../../vendor/simforever/src/profiles/presets';
import { TWO_HAND_FURY } from './twoHandFury';

/** The presets a guild member can be simulated from: the engine's, then builds it has none for. */
export const MEMBER_PRESETS: readonly ProfilePreset[] = [...PROFILE_PRESETS, TWO_HAND_FURY];
