import { readFileSync } from 'node:fs';
import { CRAFTING_PROFESSIONS, WOW_DATA_DIR } from '../config/craftingData';
import type { GameData } from '../types/planner/GameData';

const load = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, WOW_DATA_DIR), 'utf8')) as T;

export function loadGameData(): GameData {
  const facts = load<Pick<GameData, 'requires' | 'side'>>('gear/gearFacts.json');
  const { spells } = load<{ spells: Record<string, number> }>('character/recipeSpells.json');
  return {
    recipes: CRAFTING_PROFESSIONS.flatMap(
      (profession) => load<{ recipes: GameData['recipes'] }>(`professions/crafting/${profession}.json`).recipes,
    ),
    spellByAbilityId: new Map(Object.entries(spells).map(([ability, spell]) => [Number(ability), spell])),
    requires: facts.requires,
    side: facts.side,
  };
}
