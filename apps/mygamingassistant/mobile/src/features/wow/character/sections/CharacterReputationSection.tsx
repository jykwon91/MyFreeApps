import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { reputationsSummary } from "@mygamingassistant/api-client/wow/lib/character/characterReputation";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterReputationBody from "./CharacterReputationBody";
import CharacterSection from "./CharacterSection";

/** The character's standing with each faction they've met, under the game's reputation-pane headers. */
export default function CharacterReputationSection({ character }: { character: CharacterResponse }) {
  return (
    <CharacterSection summary={reputationsSummary(character.reputations)} testID={CHARACTER_TEST_IDS.reputation} title={CHARACTER_COPY.sections.reputation}>
      <CharacterReputationBody faction={character.faction} reputations={character.reputations} />
    </CharacterSection>
  );
}
