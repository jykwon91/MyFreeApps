import { findClass, type WowClassId } from "../../data/classes";
import { changeLinkHref } from "./changeLinkHref";
import { fileIcon, itemIcon } from "../icons/wowIcons";
import { changeProvenance } from "../provenance/changeProvenance";
import type { ChangeCategory } from "../../types/changes/changeCategory";
import type { ChangeEntry } from "../../types/changes/changeEntry";
import type { ChangeFileEntry } from "../../types/changes/changeFileEntry";
import type { ChangeIconRef } from "../../types/changes/changeIconRef";
import type { WowIcon } from "../../types/icons/wowIcon";
import { normalizeText } from "../../worldMap/searchText";

function iconOf(ref: ChangeIconRef | undefined): WowIcon | null {
  if (!ref) return null;
  return ref[0] === "item" ? itemIcon(ref[1]) : fileIcon(ref[1]);
}

function classesOf(ids: readonly string[] | undefined): WowClassId[] {
  return (ids ?? []).flatMap((id) => findClass(id)?.id ?? []);
}

/** A stored row as the page shows it. A class id we don't know is dropped, never guessed. */
export function decodeChangeEntry(category: ChangeCategory, entry: ChangeFileEntry): ChangeEntry {
  return {
    key: entry.key,
    category,
    kind: entry.kind,
    name: entry.name,
    summary: entry.summary,
    rows: entry.rows ?? [],
    classes: classesOf(entry.classes),
    itemId: entry.link?.[0] === "item" ? entry.link[1] : null,
    href: entry.link ? changeLinkHref(entry.link) : null,
    icon: iconOf(entry.icon),
    provenance: changeProvenance(entry),
    since: entry.since,
    searchText: normalizeText(`${entry.name} ${entry.summary}`),
  };
}
