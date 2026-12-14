import { RACES } from '../../vendor/simforever/src/game/character/definitions';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { syncDefaultRotation } from '../../vendor/simforever/src/profiles/rotation';
import { validateProfile } from '../../vendor/simforever/src/profiles/validateProfile';
import { CLASS_BY_BLIZZARD_ID } from '../config/classes';
import { SIM_LEVEL } from '../config/level';
import { profileIssues } from '../runCheckedBatch';
import type { MemberProfileResult } from '../types/MemberProfileResult';
import type { SimMember } from '../types/SimMember';
import { mapEquipment } from './mapEquipment';
import { mapTalents } from './mapTalents';
import { selectPreset } from './selectPreset';

/** A level-60 member's sim profile: the matching preset with their gear, talents, race and enchants. */
export function buildMemberProfile(member: SimMember): MemberProfileResult {
  const fail = (reasons: readonly string[]): MemberProfileResult => ({ ok: false, slug: member.slug, reasons });
  const characterClass = CLASS_BY_BLIZZARD_ID.get(member.class_id);
  if (!characterClass) return fail([`class ${member.class_id} is not in the sim`]);

  const race = RACES.find((candidate) => candidate.name === member.race);
  const talents = mapTalents(member.talents, characterClass);
  const equipment = mapEquipment(member.items);
  const reasons = [
    ...(member.level === SIM_LEVEL ? [] : [`level ${member.level}, not ${SIM_LEVEL}`]),
    ...(race ? [] : [`race ${member.race} is not in the sim`]),
    ...talents.reasons,
    ...equipment.reasons,
  ];
  if (!race || reasons.length > 0) return fail(reasons);

  const choice = selectPreset(characterClass, talents.value, equipment.value);
  if (!choice.ok) return fail(choice.reasons);

  // The preset's gear weighting and benchmark link describe its own gear, not this member's.
  const { benchmarkTemplateId: _benchmark, statValuation: _valuation, ...preset } = choice.profile;
  const profile: CharacterProfile = {
    ...preset,
    character: { ...preset.character, name: member.slug, race: race.id, level: member.level },
    talents: { ...choice.talents },
    equipment: equipment.value,
  };
  // Everything `runCheckedBatch` would refuse, so a member reported ready can be simulated.
  const synced = syncDefaultRotation(profile);
  const issues = profileIssues(synced);
  if (issues.length > 0) return fail(issues);
  const checked = validateProfile(synced);
  if (!checked.ok) return fail(checked.issues.map((issue) => `${issue.path}: ${issue.message}`));
  return {
    ok: true,
    slug: member.slug,
    presetId: choice.presetId,
    profile: checked.profile,
    assumptions: choice.assumptions,
  };
}
