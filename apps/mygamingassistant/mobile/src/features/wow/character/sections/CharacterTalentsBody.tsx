import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { characterTalentsNote } from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import CharacterSectionNote from "./CharacterSectionNote";
import CharacterTalentSets from "./CharacterTalentSets";

/** What the talents section holds once opened: why there is nothing to list, or the saved sets. */
export default function CharacterTalentsBody({ character }: { character: CharacterResponse }) {
  const classId = characterClassId(character.class_name);
  const note = characterTalentsNote(character.talents, classId, character.class_name);
  if (note || classId === undefined || !character.talents) return <CharacterSectionNote>{note ?? ""}</CharacterSectionNote>;
  return <CharacterTalentSets classId={classId} level={character.level} talents={character.talents} />;
}
