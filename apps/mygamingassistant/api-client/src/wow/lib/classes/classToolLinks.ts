import { CLASSES_COPY } from "../../data/classes/classesCopy";
import type { WowClass } from "../../data/classes";
import { DOWNRANK_CLASS_PARAM, DOWNRANK_PATH } from "../../data/downrank/downrankConfig";
import { MACRO_CLASS_PARAM, MACROS_PAGE_PATH } from "../../data/macros/macroClassFilter";
import { SPELLBOOK_PATH } from "../../data/spellbook/spellbookConfig";
import { TALENTS_PATH } from "../../data/talents/talentConfig";
import { WORLD_MAP_PAGE_PATH } from "../../data/worldMap/mapMarks";
import { classChangesHref } from "../changes/classChangesHref";
import type { ClassToolLink } from "../../types/classes/classToolLink";

/** Per-class pages a class page links to: spellbook, talents, macros, downrank (casters and healers), map, changes. */
export function classToolLinks(wowClass: WowClass): readonly ClassToolLink[] {
  const { id, name, specs } = wowClass;
  const hasDownrank = specs.some((s) => s.role === "caster" || s.role === "healer");
  const downrank = {
    href: `${DOWNRANK_PATH}?${new URLSearchParams({ [DOWNRANK_CLASS_PARAM]: id }).toString()}`,
    label: CLASSES_COPY.downrank,
    description: CLASSES_COPY.downrankDescription,
  };
  return [
    { href: `${SPELLBOOK_PATH}/${id}`, label: CLASSES_COPY.spellbook(name), description: CLASSES_COPY.spellbookDescription },
    { href: `${TALENTS_PATH}/${id}`, label: CLASSES_COPY.talents(name), description: CLASSES_COPY.talentsDescription },
    {
      href: `${MACROS_PAGE_PATH}?${new URLSearchParams({ [MACRO_CLASS_PARAM]: id }).toString()}`,
      label: CLASSES_COPY.macros,
      description: CLASSES_COPY.macrosDescription(name),
    },
    ...(hasDownrank ? [downrank] : []),
    { href: WORLD_MAP_PAGE_PATH, label: CLASSES_COPY.trainers, description: CLASSES_COPY.trainersDescription(name) },
    { href: classChangesHref(id, "spells"), label: CLASSES_COPY.spellChanges, description: CLASSES_COPY.spellChangesDescription },
    { href: classChangesHref(id, "talents"), label: CLASSES_COPY.talentChanges, description: CLASSES_COPY.talentChangesDescription },
  ];
}
