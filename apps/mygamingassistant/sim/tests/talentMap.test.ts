import { describe, expect, it } from 'vitest';
import { talentsForClass } from '../vendor/simforever/src/game/talents/talentData';
import { ENGINE_TALENT_BY_ID, MGA_TALENT_FILES } from '../src/member/talentMap';

const all = MGA_TALENT_FILES.flatMap((file) =>
  file.trees.flatMap((tree) => tree.talents.map((talent) => ({ file, talent }))),
);

describe('MGA talent ids to the engine', () => {
  it('maps every talent in our data, each to a different engine talent', () => {
    const unmapped = all.filter(({ talent }) => !ENGINE_TALENT_BY_ID.has(talent.id));
    expect(unmapped.map(({ file, talent }) => `${file.classId} ${talent.name}`)).toEqual([]);
    expect(MGA_TALENT_FILES).toHaveLength(9);
    const targets = new Set([...ENGINE_TALENT_BY_ID.values()].map((t) => `${t.characterClass}/${t.id}`));
    expect(targets.size).toBe(all.length);
  });

  it('pairs the trees in the same order', () => {
    for (const file of MGA_TALENT_FILES) {
      const engine = talentsForClass(file.classId as 'druid')!.trees;
      expect(engine).toHaveLength(file.trees.length);
      file.trees.forEach((tree, index) => {
        const slug = tree.name.toLowerCase().replace(/ /g, '_');
        expect(slug.startsWith(engine[index].id), `${file.classId} ${tree.name}`).toBe(true);
      });
    }
  });

  // A position match with a different name or rank count is a game change between
  // the two datasets' builds. Each one is listed here after being looked at.
  // Iron Will: 3 ranks since the 2026-12-15 hotfix. The engine leaves it unmodelled
  // (stun and fear duration), so its rank count can't change a result.
  it('differs in name or ranks only where listed', () => {
    const differences = all.flatMap(({ file, talent }) => {
      const engine = ENGINE_TALENT_BY_ID.get(talent.id)!;
      if (engine.name === talent.name && engine.maxRank === talent.ranks.length) return [];
      return [`${file.classId}: ${talent.name} ${talent.ranks.length} -> ${engine.name} ${engine.maxRank}`];
    });
    expect(differences).toEqual(['warrior: Iron Will 3 -> Iron Will 5']);
  });
});
