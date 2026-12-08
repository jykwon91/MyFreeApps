import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { useTalentClass } from "@mygamingassistant/api-client/wow/hooks/useTalentClass";
import { SectionError } from "@platform/mobile";
import { TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import WowFormScroll from "../shared/WowFormScroll";
import TalentCalculator from "./TalentCalculator";
import TalentsSkeleton from "./TalentsSkeleton";

/** One class's calculator once its trees (their own file) have loaded. */
export default function ClassTalents({ classId }: { classId: WowClassId }) {
  const state = useTalentClass(classId);
  if (state.status === "loading") return <TalentsSkeleton />;
  if (state.status === "error") {
    return (
      <WowFormScroll testID={TALENTS_TEST_IDS.screen}>
        <SectionError isRetrying={state.retrying} message={TALENTS_COPY.loadError} onRetry={state.retry} retryLabel={TALENT_MESSAGES.retry} retryingLabel={TALENT_MESSAGES.retrying} />
      </WowFormScroll>
    );
  }
  return <TalentCalculator data={state.data} key={classId} />;
}
