import { npcSide } from "./npcSides";
import type { QuestEnder } from "../../types/dungeons/questEnder";

/** A quest's ender from its target key ("npc:988"); none when the data can't name it. */
export function questEnder(key: string, name: string | undefined): QuestEnder[] {
  const [kind, id] = key.split(":");
  return name === undefined ? [] : [{ name, side: npcSide(kind, Number(id)) }];
}
