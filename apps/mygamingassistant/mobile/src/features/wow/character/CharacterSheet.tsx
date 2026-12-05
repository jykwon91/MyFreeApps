import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import CharacterGear from "./CharacterGear";
import CharacterHeader from "./CharacterHeader";
import CharacterStatsSection from "./CharacterStatsSection";

interface CharacterSheetProps {
  character: CharacterResponse;
  /** When Blizzard's answer arrived: a newer one gives a failed picture another try. */
  answeredAt: number;
}

/** The loaded sheet: who they are, what they wear, and their numbers. */
export default function CharacterSheet({ character, answeredAt }: CharacterSheetProps) {
  return (
    <>
      <CharacterHeader answeredAt={answeredAt} character={character} />
      <CharacterGear character={character} />
      <CharacterStatsSection character={character} />
    </>
  );
}
