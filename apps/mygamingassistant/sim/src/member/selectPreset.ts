/**
 * The engine preset a member is simulated from: it supplies the rotation,
 * consumables, raid buffs and encounter, so it has to match the build.
 *
 * Candidates are the presets of the member's class and main talent tree that
 * can use their weapons (and agree about having a pet). Between several, the
 * one sharing the most talent points wins: that is what tells a bear from a
 * cat. A tie is a failure, not a guess.
 */
import type { ClassId } from '../../vendor/simforever/src/game/character/ids';
import type { Equipment } from '../../vendor/simforever/src/game/items/Item';
import { talentsForClass } from '../../vendor/simforever/src/game/talents/talentData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { PROFILE_PRESETS } from '../../vendor/simforever/src/profiles/presets';
import type { PresetChoice } from '../types/PresetChoice';
import { weaponProblems } from './weaponProblems';

/** The index of the tree with the most points, or undefined when two tie. */
function mainTree(talents: Readonly<Record<string, number>>, characterClass: ClassId): number | undefined {
  const points = (talentsForClass(characterClass)?.trees ?? []).map((tree) =>
    tree.talents.reduce((sum, talent) => sum + (talents[talent.id] ?? 0), 0),
  );
  const most = Math.max(...points);
  return points.filter((value) => value === most).length === 1 ? points.indexOf(most) : undefined;
}

function sharedPoints(a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): number {
  return Object.entries(a).reduce((sum, [id, rank]) => sum + Math.min(rank, b[id] ?? 0), 0);
}

function petProblems(preset: CharacterProfile, talents: Readonly<Record<string, number>>): string[] {
  if (preset.character.characterClass !== 'hunter') return [];
  const hasPet = preset.character.petFamily !== undefined;
  if (hasPet !== (talents.lone_wolf ?? 0) > 0) return [];
  return [hasPet ? 'it fights with a pet and the member has Lone Wolf' : 'it has no pet and the member lacks Lone Wolf'];
}

export function selectPreset(
  characterClass: ClassId,
  talents: Readonly<Record<string, number>>,
  equipment: Equipment,
): PresetChoice {
  const tree = mainTree(talents, characterClass);
  if (tree === undefined) return { ok: false, reasons: ['no single main talent tree'] };
  const treeName = talentsForClass(characterClass)?.trees[tree]?.name;

  const sameSpec = PROFILE_PRESETS.filter((preset) => preset.characterClass === characterClass)
    .map((preset) => ({ id: preset.id, profile: preset.build() }))
    .filter(({ profile }) => mainTree(profile.talents, characterClass) === tree);
  if (sameSpec.length === 0) return { ok: false, reasons: [`the sim has no ${treeName} ${characterClass} preset`] };

  const judged = sameSpec.map((candidate) => {
    const style = candidate.profile.character.combatStyle;
    const problems = [
      ...(style ? weaponProblems(equipment, style) : ['it has no combat style']),
      ...petProblems(candidate.profile, talents),
    ];
    return { ...candidate, problems, shared: sharedPoints(talents, candidate.profile.talents) };
  });
  const usable = judged.filter((candidate) => candidate.problems.length === 0);
  if (usable.length === 0) {
    return { ok: false, reasons: judged.map(({ id, problems }) => `preset ${id}: ${problems.join('; ')}`) };
  }

  const most = Math.max(...usable.map((candidate) => candidate.shared));
  const [best, tied] = usable.filter((candidate) => candidate.shared === most);
  if (tied) return { ok: false, reasons: [`talents match ${best.id} and ${tied.id} equally`] };
  return { ok: true, presetId: best.id, profile: best.profile };
}
