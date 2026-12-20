import { createContext } from "react";

/** Opens a trainer's own recipe list. Null where trainer names aren't selectable (classes, gathering, Cooking, Fishing). */
export const SelectTrainerContext = createContext<((npcId: number) => void) | null>(null);
