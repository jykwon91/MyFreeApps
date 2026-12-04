import { HUNTER_PETS_COPY, hunterPetsNoteParagraphs } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { countSeenBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/countSeenBeasts";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { useMemo } from "react";
import AboutPageRow from "../shared/AboutPageRow";

/** Where the three lists come from, with how many of the beasts our client has met. */
export default function HunterPetsAbout({ beasts }: { beasts: readonly TamableBeast[] }) {
  const paragraphs = useMemo(() => hunterPetsNoteParagraphs(countSeenBeasts(beasts)), [beasts]);
  return <AboutPageRow paragraphs={paragraphs} title={HUNTER_PETS_COPY.noteTitle} />;
}
