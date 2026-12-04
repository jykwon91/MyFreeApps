import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { useClassChanges } from "@mygamingassistant/api-client/wow/hooks/useClassChanges";
import { classChangesHref } from "@mygamingassistant/api-client/wow/lib/changes/classChangesHref";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { SectionError } from "@platform/mobile";
import { CLASS_MESSAGES } from "../../../constants/wowClasses";
import SectionCard from "../shared/SectionCard";
import ChangeGroup from "./ChangeGroup";
import ClassChangesSkeleton from "./ClassChangesSkeleton";

interface ClassChangesSectionProps {
  classId: WowClassId;
  className: string;
}

/** The class's talents and spells that differ from Classic. */
export default function ClassChangesSection({ classId, className }: ClassChangesSectionProps) {
  const state = useClassChanges(classId);

  function renderBody() {
    if (state.status === "loading") return <ClassChangesSkeleton />;
    if (state.status === "error") {
      return (
        <SectionError
          isRetrying={state.retrying}
          message={CLASS_MESSAGES.changesFailed(className)}
          onRetry={state.retry}
          retryLabel={CLASS_MESSAGES.retry}
          retryingLabel={CLASS_MESSAGES.retrying}
        />
      );
    }
    return (
      <>
        <ChangeGroup entries={state.data.talents} heading={CLASSES_COPY.changedTalents} seeAllHref={classChangesHref(classId)} />
        <ChangeGroup entries={state.data.spells} heading={CLASSES_COPY.changedSpells} seeAllHref={classChangesHref(classId, "spells")} />
      </>
    );
  }

  return (
    <SectionCard tag={{ provenance: PROVENANCE.classic }} title={CLASSES_COPY.changedVsClassic}>
      {renderBody()}
    </SectionCard>
  );
}
