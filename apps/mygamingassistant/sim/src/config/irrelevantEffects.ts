import type { IrrelevantRule } from '../types/IrrelevantRule';
import { DEFAULT_TARGET } from './defaultTarget';
import { RESISTANCE_LINE } from './resistFights';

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
      'The engine has no positions, so nothing moves; only a Hunter\'s melee weave runs, and it reads the run speed of the enchant on its boots (Minor Speed, or the client\'s "Increases movement speed by 8%.").',
    exceptFor: ['hunter'],
  },
  {
    id: 'movement-burst',
    pattern: new RegExp(
      `^(?:${[
        'Increases run speed by \\d+% for \\d+ sec\\. \\(\\d+ min cooldown\\)',
        'These boots significantly increase your run speed for \\d+ sec\\. WARNING: Their power supply and gyros do not always function as intended\\. \\(\\d+ min cooldown\\)',
        'When struck in combat, has a \\d+% chance to increase your movement speed by \\d+% for \\d+ sec\\. Can only occur once every \\d+ sec\\.',
      ].join('|')})$`,
    ),
    reason: 'The engine has no positions, so nothing moves; only a Hunter\'s melee weave runs, and it reads no burst of speed.',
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
    // "spell N: <name>" is how the client's gathering enchants read: it can't word their spells.
    pattern:
      /^(?:\+\d+ (?:Fishing|Herbalism|Mining|Skinning(?: Skill)?)|spell (?:13611: Mining|13614: Herbalism|13615: Fishing|13697: Skinning|13838: Advanced Mining|13839: Advanced Herbalism|24303: Fishing)|Lockpicking \+\d+\.|Increases your lockpicking skill slightly\.)$/,
    reason: 'A gathering or lockpicking skill has no use in combat.',
  },
  {
    id: 'falling',
    pattern: /^(?:Reduces damage from falling|While equipped, the wearer suffers less damage from falls)\.$/,
    reason: 'Nothing in a fight falls.',
  },
  {
    id: 'fall-speed',
    pattern: /^Reduces your fall speed for \d+ sec\. \(\d+ min cooldown\)$/,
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
    pattern: RESISTANCE_LINE,
    reason:
      'Resistance is the wearer\'s against spells, and nothing in the PvE fights casts one at a simulated character; the resistance fights read it (`resist/wornResistances.ts`).',
  },
  {
    id: 'boss-stun',
    pattern:
      /^(?:Stuns target for \d+ sec\.|Harness the power of lightning to strike the target, stunning them for \d+ sec\. Stuns players in water for \d+ times as long\. \(\d+ Min Cooldown\))$/,
    reason: 'Raid bosses are immune to stuns, and the simulated target is one.',
  },
  {
    id: 'boss-control',
    pattern: new RegExp(
      `^(?:${[
        'Captures the target in a net for \\d+ sec\\. .+ \\(\\d+ min cooldown\\)',
        'Engage in mental combat with a humanoid target to try and control their mind\\. .+ \\(\\d+ min cooldown\\)',
        'When struck in combat has a \\d+% chance of freezing the attacker in place for \\d+ sec\\. Can only occur once every \\d+ sec\\.',
      ].join('|')})$`,
    ),
    reason:
      'Raid bosses are immune to nets, roots and mind control; and with no positions in the engine, holding the boss in place changes nothing.',
  },
  {
    id: 'creature-only-control',
    pattern: /^Fear all Demons within (?:\$r|\d+) yds for (?:\$d|\d+ sec)\.$/,
    reason: `It works only on Demons, and the target is ${DEFAULT_TARGET}.`,
  },
  {
    id: 'loss-of-control-break',
    pattern: new RegExp(
      `^(?:${[
        'Removes all movement impairing effects and all effects which cause loss of control of your character\\. \\(\\d+ min cooldown\\)',
        'Removes existing Immobilizing effects and makes you immune to Immobilizing effects for \\d+ sec\\. \\(\\d+ min cooldown\\)',
        'When struck in combat, has a \\d+% chance to remove a Snare effect from yourself\\. Can only occur once every \\d+ sec\\.',
      ].join('|')})$`,
    ),
    reason: 'Nothing in a simulated fight slows, roots, stuns or takes control of a character: the boss only swings.',
  },
  {
    id: 'out-of-combat-resurrection',
    pattern:
      /^Jumper Cables will sometimes be able to shock a dead player back to life\. Cannot be used when in combat\. \(\d+ min cooldown\)$/,
    reason: 'It cannot be used in combat, and a death ends a simulated character\'s fight.',
  },
  {
    id: 'pet-heal',
    pattern: /^Heal your pet for \d+ to \d+\. \(\d+ Min Cooldown\)$/,
    reason: 'The boss swings only at the character it faces, never a pet, so a pet never needs healing.',
  },
  {
    id: 'enemy-spells',
    pattern: new RegExp(
      `^(?:${[
        'Reflects (?:Fire|Frost|Nature|Shadow|Arcane) spells back at their caster for \\d+ sec\\. \\(\\d+ Min Cooldown\\)',
        'Reduces the hit chance of Silence effects against you by \\d+%\\.',
      ].join('|')})$`,
    ),
    reason: 'The boss casts no spells, so nothing is reflected or silenced.',
  },
  {
    id: 'caster-struck',
    pattern: new RegExp(
      `^(?:${[
        'Gives you a \\d+% chance to avoid interruption caused by damage while casting [\\w ]+\\.',
        'When damaged, has a chance to reduce threat level on all enemies by a small amount for \\d+ sec\\.',
      ].join('|')})$`,
    ),
    reason:
      'The boss swings only at a tank (`encounter.targetAttacks`); a damage dealer or healer is never struck, so nothing interrupts its casts or answers its being hit.',
    exceptFor: ['warrior', 'druid', 'paladin'],
  },
  {
    id: 'ability-not-cast',
    pattern: /^Reduces the cooldown of your Fade ability by \d+ sec\.$/,
    reason: 'No rotation casts Fade: the boss targets the tank alone, so nothing needs to lose its attention.',
  },
  {
    id: 'loot',
    pattern: /^Allows for acquisition of Scourgestones on behalf of the Argent Dawn\.$/,
    reason: 'Scourgestones are loot from Undead, not part of a fight.',
  },
  {
    id: 'teleport',
    pattern: /^Safely transport yourself to [\w' ]+ in [\w' ]+! .+ \(\d+ hr cooldown\)$/,
    reason: 'A teleport ends the fight rather than changing it.',
  },
];
