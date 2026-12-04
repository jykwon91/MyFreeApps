import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import ChangeSubSection from "@/games/wow-forever/components/classes/ChangeSubSection";
import { CHANGES_PATH, CHANGE_CATEGORY_PARAM, CHANGE_CLASS_PARAM } from "@mygamingassistant/api-client/wow/data/changes/changeFeedConfig";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { ClassChanges } from "@mygamingassistant/api-client/wow/types/changes/classChanges";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";

interface ClassChangesSectionProps {
  classId: WowClassId;
  data: ClassChanges;
}

/** Changed talents and class spells vs Classic — a preview with counts and "See all" links. */
export default function ClassChangesSection({ classId, data }: ClassChangesSectionProps) {
  const talentsUrl = `${CHANGES_PATH}?${new URLSearchParams({ [CHANGE_CLASS_PARAM]: classId })}`;
  const spellsUrl = `${CHANGES_PATH}?${new URLSearchParams({ [CHANGE_CATEGORY_PARAM]: "spells", [CHANGE_CLASS_PARAM]: classId })}`;

  return (
    <section aria-labelledby="class-changes-heading" className="space-y-4" data-testid="class-changes-section">
      <h2
        id="class-changes-heading"
        className="flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground"
      >
        {CLASSES_COPY.changedVsClassic}
        <ProvenanceBadge provenance={PROVENANCE.classic} />
      </h2>

      <ChangeSubSection
        heading={CLASSES_COPY.changedTalents}
        entries={data.talents}
        seeAllHref={talentsUrl}
        testId="class-changes-talents"
      />

      <ChangeSubSection
        heading={CLASSES_COPY.changedSpells}
        entries={data.spells}
        spellbookClassId={classId}
        seeAllHref={spellsUrl}
        testId="class-changes-spells"
      />
    </section>
  );
}
