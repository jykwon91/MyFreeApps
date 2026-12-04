import ClassNavLink from "@/games/wow-forever/components/classes/ClassNavLink";
import { CHANGES_PATH, CHANGE_CATEGORY_PARAM, CHANGE_CLASS_PARAM } from "@mygamingassistant/api-client/wow/data/changes/changeFeedConfig";
import { DOWNRANK_PATH } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { MACRO_CLASS_PARAM } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";
import { WORLD_MAP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/worldMap/mapMarks";
import type { WowClass, WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";

interface ClassNavLinksProps {
  classId: WowClassId;
  wowClass: WowClass;
}

/** Links to per-class pages from the class hub: spellbook, talents, macros, downrank, map, changes. */
export default function ClassNavLinks({ classId, wowClass }: ClassNavLinksProps) {
  const hasDownrank = wowClass.specs.some((s) => s.role === "caster" || s.role === "healer");
  const macrosHref = `/wow-forever/macros?${new URLSearchParams({ [MACRO_CLASS_PARAM]: classId })}`;
  const changesSpellsHref = `${CHANGES_PATH}?${new URLSearchParams({ [CHANGE_CATEGORY_PARAM]: "spells", [CHANGE_CLASS_PARAM]: classId })}`;
  const changesTalentsHref = `${CHANGES_PATH}?${new URLSearchParams({ [CHANGE_CATEGORY_PARAM]: "talents", [CHANGE_CLASS_PARAM]: classId })}`;

  return (
    <section aria-labelledby="class-links-heading" className="space-y-2">
      <h2 id="class-links-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {CLASSES_COPY.toolsFor(wowClass.name)}
      </h2>
      <nav aria-label={CLASSES_COPY.pagesOf(wowClass.name)} className="flex flex-col gap-2">
        <ClassNavLink to={`${SPELLBOOK_PATH}/${classId}`} label={CLASSES_COPY.spellbook(wowClass.name)} description={CLASSES_COPY.spellbookDescription} />
        <ClassNavLink to={`/wow-forever/talents/${classId}`} label={CLASSES_COPY.talents(wowClass.name)} description={CLASSES_COPY.talentsDescription} />
        <ClassNavLink to={macrosHref} label={CLASSES_COPY.macros} description={CLASSES_COPY.macrosDescription(wowClass.name)} />
        {hasDownrank ? (
          <ClassNavLink to={DOWNRANK_PATH} label={CLASSES_COPY.downrank} description={CLASSES_COPY.downrankDescription} />
        ) : null}
        <ClassNavLink
          to={WORLD_MAP_PAGE_PATH}
          label={CLASSES_COPY.trainers}
          description={CLASSES_COPY.trainersDescription(wowClass.name)}
        />
        <ClassNavLink to={changesSpellsHref} label={CLASSES_COPY.spellChanges} description={CLASSES_COPY.spellChangesDescription} />
        <ClassNavLink to={changesTalentsHref} label={CLASSES_COPY.talentChanges} description={CLASSES_COPY.talentChangesDescription} />
      </nav>
    </section>
  );
}
