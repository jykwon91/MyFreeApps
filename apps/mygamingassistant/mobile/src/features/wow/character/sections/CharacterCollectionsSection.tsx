import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { MOUNTS_NONE_NOTE, PETS_NONE_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterCollectionsConfig";
import { collectionsSummary } from "@mygamingassistant/api-client/wow/lib/character/characterCollections";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterCollectionList from "./CharacterCollectionList";
import CharacterSection from "./CharacterSection";

/** The character's mounts and pets, by name. */
export default function CharacterCollectionsSection({ character }: { character: CharacterResponse }) {
  const { mounts, pets } = character.collections;
  return (
    <CharacterSection summary={collectionsSummary(character.collections)} testID={CHARACTER_TEST_IDS.collections} title={CHARACTER_COPY.sections.collections}>
      <CharacterCollectionList emptyNote={MOUNTS_NONE_NOTE} items={mounts} noun="mounts" testID={CHARACTER_TEST_IDS.mounts} title={CHARACTER_COPY.mounts} />
      <CharacterCollectionList emptyNote={PETS_NONE_NOTE} items={pets} noun="pets" testID={CHARACTER_TEST_IDS.pets} title={CHARACTER_COPY.pets} />
    </CharacterSection>
  );
}
