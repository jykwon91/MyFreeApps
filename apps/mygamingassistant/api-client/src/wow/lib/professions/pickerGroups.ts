import { PROFESSION_GROUPS, type GuideProfession, type ProfessionGroup } from "../../data/professions/professionPicker";

/** What the picker calls the character's own professions, listed first. */
export const MINE_GROUP_LABEL = "Yours";

/** The character's professions first as one group; the rest stay in their groups, with the empty ones dropped. */
export function pickerGroups(mine: readonly GuideProfession[]): readonly ProfessionGroup<GuideProfession>[] {
  if (mine.length === 0) return PROFESSION_GROUPS;
  const all = PROFESSION_GROUPS.flatMap((g) => g.options);
  const yours = mine.flatMap((id) => all.find((o) => o.id === id) ?? []);
  const rest = PROFESSION_GROUPS.map((g) => ({ ...g, options: g.options.filter((o) => !mine.includes(o.id)) })).filter((g) => g.options.length > 0);
  return [{ label: MINE_GROUP_LABEL, options: yours }, ...rest];
}
