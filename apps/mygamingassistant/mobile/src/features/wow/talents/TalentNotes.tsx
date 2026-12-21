import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import PlainNote from "../shared/PlainNote";

/** What to tell before the trees, when it applies. */
export default function TalentNotes({ isLinkBroken }: { isLinkBroken: boolean }) {
  return isLinkBroken ? <PlainNote testID={TALENTS_TEST_IDS.brokenLink} text={TALENTS_COPY.brokenLink} /> : null;
}
