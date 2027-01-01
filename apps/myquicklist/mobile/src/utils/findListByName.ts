import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";

/** The list a widget's setting names: same words, ignoring case and spacing around them; undefined when none is. */
export function findListByName(lists: readonly QuickList[], name: string): QuickList | undefined {
  const wanted = name.trim().toLowerCase();
  if (wanted === "") return undefined;
  return lists.find((list) => list.name.trim().toLowerCase() === wanted);
}
