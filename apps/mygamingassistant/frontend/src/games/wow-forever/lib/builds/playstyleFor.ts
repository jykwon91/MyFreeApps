import type { WowClassId } from "@/games/wow-forever/data/classes";
import { DEFAULT_PLAYSTYLE, PLAYSTYLES } from "@/games/wow-forever/data/builds/playstyles";
import type { Playstyle } from "@/games/wow-forever/types/builds/playstyle";

/** The choices a class gets. */
export function playstylesFor(classId: WowClassId): Playstyle[] {
  return PLAYSTYLES.filter((p) => p.classes === null || p.classes.includes(classId));
}

/** The named playstyle when this class has it, else the default. */
export function playstyleFor(classId: WowClassId, id: string | null | undefined): Playstyle {
  const offered = playstylesFor(classId);
  return offered.find((p) => p.id === id) ?? offered.find((p) => p.id === DEFAULT_PLAYSTYLE) ?? offered[0];
}
