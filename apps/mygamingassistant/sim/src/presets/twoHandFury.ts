import { resource } from '../../vendor/simforever/src/game/rotations/apl';
import type { ProfilePreset } from '../../vendor/simforever/src/profiles/presets';
import { PRESETS_BY_ID } from '../../vendor/simforever/src/profiles/presets';
import { syncDefaultRotation } from '../../vendor/simforever/src/profiles/rotation';
import { isStartAutoAttack } from '../../vendor/simforever/src/game/abilities/autoAttack';
import {
  TWO_HAND_FURY_HEROIC_STRIKE_RAGE,
  TWO_HAND_FURY_LABEL,
  TWO_HAND_FURY_PRESET_ID,
  TWO_HAND_FURY_ROTATION_NAME,
} from '../config/twoHandFury';

/**
 * DW Fury's build with a two-hander: its talents, Berserker Stance, pre-pull and list (Heroic
 * Strike at the guide's threshold), and 2H Arms' gear and one-weapon consumables. See
 * `config/twoHandFury.ts` for the source.
 */
export const TWO_HAND_FURY: ProfilePreset = {
  id: TWO_HAND_FURY_PRESET_ID,
  label: TWO_HAND_FURY_LABEL,
  detail: 'Orc, two-hander, Berserker Stance, standing target',
  characterClass: 'warrior',
  build: () => {
    const fury = PRESETS_BY_ID.get('dw_fury')!.build();
    const arms = PRESETS_BY_ID.get('two_hand_arms')!.build();
    const {
      multiTarget: _multiTarget,
      benchmarkTemplateId: _benchmark,
      statValuation: _valuation,
      ...base
    } = fury;
    return syncDefaultRotation({
      ...base,
      character: { ...fury.character, name: TWO_HAND_FURY_LABEL, combatStyle: 'two_hander' },
      equipment: arms.equipment,
      consumables: arms.consumables,
      precombat: (fury.precombat ?? []).filter((entry) => !isStartAutoAttack(entry.abilityId)),
      rotation: {
        source: 'custom',
        name: TWO_HAND_FURY_ROTATION_NAME,
        entries: fury.rotation.entries.map((entry) =>
          entry.abilityId === 'heroic_strike'
            ? { ...entry, condition: resource('atLeast', TWO_HAND_FURY_HEROIC_STRIKE_RAGE, 'rage') }
            : entry,
        ),
      },
    });
  },
};
