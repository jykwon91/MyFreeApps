import type { IrrelevantRule } from '../types/IrrelevantRule';

/**
 * Effect lines the engine doesn't model because they can't change a fight it simulates.
 *
 * Each reason names what the engine lacks, so a rule is removed the day the engine gains it. A line
 * no rule matches stays listed as not modelled.
 */
export const IRRELEVANT_EFFECT_RULES: readonly IrrelevantRule[] = [
  {
    id: 'stealth-level',
    pattern: /^Increases your effective stealth (?:detection )?level by \d+(?:\.\d+)?\.$/,
    reason: 'Nothing in a fight is hidden or looking: the target is engaged from the first second.',
  },
  {
    id: 'movement-speed',
    pattern: new RegExp(
      `^(?:${[
        'Minor Speed',
        'Run speed increased slightly\\.',
        'Increases run speed by \\d+%\\.',
        'Increases (?:your )?movement speed by \\d+%\\.',
        'Increases running and swimming speed by \\d+%\\.',
        'Minor increase to running and swimming speed\\. Does not stack with similar effects\\.',
        'Increases the speed of your Ghost Wolf ability by \\d+%\\.',
        'Increases your movement speed by \\d+% while in Bear, Cat, or Travel Form\\. Only active outdoors\\.',
      ].join('|')})$`,
    ),
    reason:
      'The engine has no positions, so nothing moves; only a Hunter\'s melee weave runs, and it reads the engine\'s Minor Speed enchant alone.',
    exceptFor: ['hunter'],
  },
  {
    id: 'mounted-speed',
    pattern:
      /^(?:Increases mounted movement speed by \d+%|Increases mount speed by \d+%|Increases movement speed while mounted by \d+%\. This effect does not stack with similar effects)\.?$/,
    reason: 'Nobody fights mounted.',
  },
  {
    id: 'profession-skill',
    pattern: /^(?:\+\d+ (?:Fishing|Herbalism|Mining|Skinning)|Lockpicking \+\d+\.|Increases your lockpicking skill slightly\.)$/,
    reason: 'A gathering or lockpicking skill has no use in combat.',
  },
  {
    id: 'falling',
    pattern: /^(?:Reduces damage from falling|While equipped, the wearer suffers less damage from falls)\.$/,
    reason: 'Nothing in a fight falls.',
  },
  {
    id: 'swim-speed',
    pattern: /^Increases swim speed by \d+%\.$/,
    reason: 'No fight is in water.',
  },
  {
    id: 'cosmetic',
    pattern: /^Impress others with your fashion sense\.$/,
    reason: 'It does nothing.',
  },
  {
    id: 'breathing',
    pattern: /^(?:Underwater Breath|Underwater breath|Water breathing) lasts \d+% longer than normal\.$/,
    reason: 'No fight is underwater.',
  },
  {
    id: 'minimap',
    pattern: /^Nearby [\w' ]+ appears? on the minimap\.$/,
    reason: 'The minimap is not part of a fight.',
  },
  {
    id: 'battleground-return',
    pattern: /^Returns you to the sanctuary of (?:Dun Baldar|Frostwolf Keep)\.(?: \(2 [Mm]in [Cc]ooldown\))?$/,
    reason: 'A teleport out of Alterac Valley ends the fight rather than changing it.',
  },
  {
    id: 'wearer-resistance',
    pattern: /^\+\d+ (?:All|Fire|Frost|Nature|Shadow|Arcane|Holy) Resistances?\.?$/,
    reason:
      'Resistance is the wearer\'s against spells, and nothing casts a spell at a simulated character (the engine\'s `Item.resistances`).',
  },
];
