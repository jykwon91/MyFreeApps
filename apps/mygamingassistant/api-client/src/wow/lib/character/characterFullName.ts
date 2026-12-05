import type { CharacterResponse } from "../../types/character/characterResponse";

/** "Jason Kwon". */
export function characterFullName(character: Pick<CharacterResponse, "name" | "surname">): string {
  return [character.name, character.surname].filter(Boolean).join(" ");
}
