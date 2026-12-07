import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { talentsSummary } from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterSection from "./CharacterSection";
import CharacterTalentsBody from "./CharacterTalentsBody";

/** The character's talents as Blizzard saved them at the last log out, read against MGA's copy of the class's trees. */
export default function CharacterTalentsSection({ character }: { character: CharacterResponse }) {
  return (
    <CharacterSection summary={talentsSummary(character.talents)} testID={CHARACTER_TEST_IDS.talents} title={CHARACTER_COPY.sections.talents}>
      <CharacterTalentsBody character={character} />
    </CharacterSection>
  );
}
