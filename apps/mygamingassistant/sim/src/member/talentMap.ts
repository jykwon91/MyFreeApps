/**
 * MGA's talent ids (Blizzard's) to the engine's, matched by class, tree position,
 * row and column: the two datasets name a few talents differently across game
 * builds, but a talent's place in the tree is what the game keeps.
 */
import druid from '../../../api-client/src/wow/data/talents/druid.json';
import hunter from '../../../api-client/src/wow/data/talents/hunter.json';
import mage from '../../../api-client/src/wow/data/talents/mage.json';
import paladin from '../../../api-client/src/wow/data/talents/paladin.json';
import priest from '../../../api-client/src/wow/data/talents/priest.json';
import rogue from '../../../api-client/src/wow/data/talents/rogue.json';
import shaman from '../../../api-client/src/wow/data/talents/shaman.json';
import warlock from '../../../api-client/src/wow/data/talents/warlock.json';
import warrior from '../../../api-client/src/wow/data/talents/warrior.json';
import type { ClassId } from '../../vendor/simforever/src/game/character/ids';
import { talentsForClass } from '../../vendor/simforever/src/game/talents/talentData';
import type { EngineTalent } from '../types/EngineTalent';

export const MGA_TALENT_FILES = [druid, hunter, mage, paladin, priest, rogue, shaman, warlock, warrior];

function buildTalentMap(): ReadonlyMap<number, EngineTalent> {
  const map = new Map<number, EngineTalent>();
  for (const file of MGA_TALENT_FILES) {
    const characterClass = file.classId as ClassId;
    const engineTrees = talentsForClass(characterClass)?.trees ?? [];
    file.trees.forEach((tree, treeIndex) => {
      for (const talent of tree.talents) {
        const match = engineTrees[treeIndex]?.talents.find(
          (candidate) => candidate.row === talent.tier && candidate.col === talent.column,
        );
        if (!match) continue;
        map.set(talent.id, {
          characterClass,
          id: match.id,
          name: match.name,
          sourceName: talent.name,
          maxRank: match.ranks,
        });
      }
    });
  }
  return map;
}

export const ENGINE_TALENT_BY_ID = buildTalentMap();
