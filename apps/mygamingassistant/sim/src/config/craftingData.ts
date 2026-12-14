/** The website's generated game data the planner reads, relative to this package. */
export const WOW_DATA_DIR = new URL('../../../api-client/src/wow/data/', import.meta.url);
export const CRAFTING_PROFESSIONS = [
  'alchemy',
  'blacksmithing',
  'enchanting',
  'engineering',
  'firstaid',
  'leatherworking',
  'tailoring',
] as const;
