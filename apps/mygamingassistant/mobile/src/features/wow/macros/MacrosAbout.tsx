import { MACRO_NAMES } from "@mygamingassistant/api-client/wow/data/macros/macroNames";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { MACRO_MESSAGES } from "../../../constants/wowMacros";
import AboutPageRow from "../shared/AboutPageRow";

/** What the macros were checked against, and what hasn't been tested. */
export default function MacrosAbout() {
  return (
    <AboutPageRow
      paragraphs={[[MACROS_COPY.infoAlert(MACRO_NAMES.clientBuild), " ", { provenance: PROVENANCE.unconfirmed }, "."]]}
      title={MACRO_MESSAGES.aboutTitle}
    />
  );
}
