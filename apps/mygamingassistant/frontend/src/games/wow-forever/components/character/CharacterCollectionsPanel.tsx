import CharacterCollapsibleSection from "@/games/wow-forever/components/character/CharacterCollapsibleSection";
import CharacterCollectibleList from "@/games/wow-forever/components/character/CharacterCollectibleList";
import { MOUNTS_NONE_NOTE, PETS_NONE_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterCollectionsConfig";
import { collectionsSummary } from "@mygamingassistant/api-client/wow/lib/character/characterCollections";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/** The character's mounts and pets, by name. Starts closed. */
export default function CharacterCollectionsPanel({ character }: { character: CharacterResponse }) {
  const { mounts, pets } = character.collections;
  return (
    <CharacterCollapsibleSection
      title={CHARACTER_COPY.sections.collections}
      summary={collectionsSummary(character.collections)}
      defaultOpen={false}
      testId="character-collections"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <CharacterCollectibleList title={CHARACTER_COPY.mounts} items={mounts} emptyNote={MOUNTS_NONE_NOTE} testId="character-mounts" />
        <CharacterCollectibleList title={CHARACTER_COPY.pets} items={pets} emptyNote={PETS_NONE_NOTE} testId="character-pets" />
      </div>
    </CharacterCollapsibleSection>
  );
}
