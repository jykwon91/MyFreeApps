import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { View } from "react-native";
import { TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import AboutPageRow from "../shared/AboutPageRow";

/** Where the trees come from, and what "changed in Forever" compares with. */
export default function TalentAbout({ apiBuild }: { apiBuild: string }) {
  return (
    <View testID={TALENTS_TEST_IDS.about}>
      <AboutPageRow paragraphs={[[TALENTS_COPY.footnoteSource(apiBuild)], [TALENTS_COPY.footnoteChanges]]} title={TALENT_MESSAGES.aboutTitle} />
    </View>
  );
}
