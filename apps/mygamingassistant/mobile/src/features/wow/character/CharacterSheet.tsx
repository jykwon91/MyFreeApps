import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import CharacterGear from "./CharacterGear";
import CharacterHeader from "./CharacterHeader";
import CharacterStatsSection from "./CharacterStatsSection";
import CharacterCollectionsSection from "./sections/CharacterCollectionsSection";
import CharacterDungeonsSection from "./sections/CharacterDungeonsSection";
import CharacterProfessionsSection from "./sections/CharacterProfessionsSection";
import CharacterPvpSection from "./sections/CharacterPvpSection";
import CharacterReputationSection from "./sections/CharacterReputationSection";
import CharacterTalentsSection from "./sections/CharacterTalentsSection";

interface CharacterSheetProps {
  character: CharacterResponse;
  /** When Blizzard's answer arrived: a newer one gives a failed picture another try. */
  answeredAt: number;
  /** Drawn from the copy kept on the phone: nothing on it changes what MGA's pages use, and no picture is kept. */
  isSaved?: boolean;
}

/** The loaded sheet: who they are, what they wear, and their numbers. */
export default function CharacterSheet({ character, answeredAt, isSaved = false }: CharacterSheetProps) {
  return (
    <>
      <CharacterHeader answeredAt={answeredAt} character={character} isSaved={isSaved} />
      <CharacterGear character={character} />
      <CharacterStatsSection character={character} />
      <CharacterProfessionsSection character={character} />
      <CharacterReputationSection character={character} />
      <CharacterTalentsSection character={character} />
      <CharacterDungeonsSection character={character} />
      <CharacterPvpSection character={character} />
      <CharacterCollectionsSection character={character} />
    </>
  );
}
