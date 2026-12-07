import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { professionsSummary } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterProfessionsBody from "./CharacterProfessionsBody";
import CharacterSection from "./CharacterSection";

/** The character's professions as Blizzard saved them at the last log out, and the recipes each knows. */
export default function CharacterProfessionsSection({ character }: { character: CharacterResponse }) {
  return (
    <CharacterSection summary={professionsSummary(character.professions)} testID={CHARACTER_TEST_IDS.professions} title={CHARACTER_COPY.sections.professions}>
      <CharacterProfessionsBody professions={character.professions} />
    </CharacterSection>
  );
}
