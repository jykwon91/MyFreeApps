import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACES_STATUS } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { useRaces } from "@mygamingassistant/api-client/wow/hooks/useRaces";
import { racesForClass } from "@mygamingassistant/api-client/wow/lib/classes/classRaces";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { SectionError } from "@platform/mobile";
import { CLASS_MESSAGES } from "../../../constants/wowClasses";
import SectionCard from "../shared/SectionCard";
import ClassRaceChips from "./ClassRaceChips";
import ClassRacesSkeleton from "./ClassRacesSkeleton";

/** The races that can be this class. */
export default function ClassRacesSection({ classId }: { classId: WowClassId }) {
  const state = useRaces();

  function renderBody() {
    if (state.status === RACES_STATUS.loading) return <ClassRacesSkeleton />;
    if (state.status === RACES_STATUS.error) {
      return (
        <SectionError
          isRetrying={state.retrying}
          message={RACES_COPY.loadError}
          onRetry={state.retry}
          retryLabel={CLASS_MESSAGES.retry}
          retryingLabel={CLASS_MESSAGES.retrying}
        />
      );
    }
    return <ClassRaceChips races={racesForClass(classId, state.data.races)} />;
  }

  return (
    <SectionCard tag={{ provenance: PROVENANCE.client }} title={CLASSES_COPY.playableRaces}>
      {renderBody()}
    </SectionCard>
  );
}
