import type { AuraDefinition, CastReaction, Reaction } from '../../vendor/simforever/src/engine';
import type { ClassId, CombatStyleId } from '../../vendor/simforever/src/game/character/ids';
import type { Equipment } from '../../vendor/simforever/src/game/items/Item';
import { gearEffectRuleFor } from './gearEffectRuleFor';
import { irrelevantRuleFor } from './irrelevantRuleFor';
import { wornEffects } from './wornEffects';

/**
 * What the worn gear does beyond its stats, for one fight: every line a gear effect rule models,
 * built fresh so each fight keeps its own cooldowns. Called by the engine's player factory.
 */
export function gearEffectsFor(
  equipment: Equipment,
  style: CombatStyleId,
  characterClass: ClassId,
): { reactions: Reaction[]; castReactions: CastReaction[]; openingAuras: AuraDefinition[] } {
  const built = { reactions: [] as Reaction[], castReactions: [] as CastReaction[], openingAuras: [] as AuraDefinition[] };
  for (const line of wornEffects(equipment, style)) {
    if (irrelevantRuleFor(line.text, characterClass)) continue;
    const found = gearEffectRuleFor(line);
    if (!found) continue;
    const behaviour = found.rule.build(found.match, line, { characterClass, style });
    built.reactions.push(...(behaviour.reactions ?? []));
    built.castReactions.push(...(behaviour.castReactions ?? []));
    built.openingAuras.push(...(behaviour.openingAuras ?? []));
  }
  return built;
}
