import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { View } from "react-native";
import { SPELLBOOK_MESSAGES, SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import AboutPageRow from "../shared/AboutPageRow";

/** Where the spellbook comes from, and which parts are Classic. */
export default function SpellbookAbout({ clientBuild }: { clientBuild: string }) {
  return (
    <View testID={SPELLBOOK_TEST_IDS.about}>
      <AboutPageRow
        paragraphs={[[SPELLBOOK_COPY.noteClient(clientBuild), " ", { provenance: PROVENANCE.client }], [SPELLBOOK_COPY.noteClassic]]}
        title={SPELLBOOK_MESSAGES.aboutTitle}
      />
    </View>
  );
}
