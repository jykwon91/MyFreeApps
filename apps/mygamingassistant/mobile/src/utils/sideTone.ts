import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { ChipTone } from "@platform/mobile";
import { SIDE_TONE } from "../constants/mapBoardLayout";

/** The chip colour that names a lineup's side; a lineup for both sides, or none, gets no colour. */
export function sideTone(side: Lineup["side"]): ChipTone {
  return side && side !== "any" ? SIDE_TONE[side] : "neutral";
}
