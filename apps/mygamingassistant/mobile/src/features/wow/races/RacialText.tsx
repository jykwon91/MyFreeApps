import { RACE_COMPARE_COLUMNS, RACIAL_STATUS } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { Racial } from "@mygamingassistant/api-client/wow/types/races/racial";
import RacialTextBlock from "./RacialTextBlock";

/** Forever's text; Classic's then Forever's when it changed; Classic's alone for a racial Forever removed. */
export default function RacialText({ racial }: { racial: Racial }) {
  const { status, variants, classicVariants } = racial;
  if (status === RACIAL_STATUS.removed) {
    return classicVariants ? <RacialTextBlock isMuted provenance={PROVENANCE.classic} variants={classicVariants} /> : null;
  }
  if (status === RACIAL_STATUS.changed && classicVariants) {
    return (
      <>
        <RacialTextBlock heading={RACE_COMPARE_COLUMNS.classic} provenance={PROVENANCE.classic} variants={classicVariants} />
        <RacialTextBlock heading={RACE_COMPARE_COLUMNS.forever} provenance={PROVENANCE.client} variants={variants} />
      </>
    );
  }
  return <RacialTextBlock provenance={PROVENANCE.client} variants={variants} />;
}
