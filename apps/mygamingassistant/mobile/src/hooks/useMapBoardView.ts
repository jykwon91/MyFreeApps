import { useLocalSearchParams, useRouter } from "expo-router";
import { BOARD_PARAM } from "../constants/filterParams";
import type { MinimapPinMode } from "../types/MinimapPinMode";
import { slugOrNull } from "../utils/filterParams";
import { parsePinMode, pinModeParam } from "../utils/minimapPinMode";

interface MapBoardViewState {
  /** Which ends of the lineups the minimap pins; null for none. */
  pinMode: MinimapPinMode | null;
  setPinMode: (mode: MinimapPinMode | null) => void;
  /** The lineup the board was opened on (from its own screen's map link), or null. */
  focusedLineupId: string | null;
  /** Lets go of the lineup the board was opened on, so a link to one that isn't there stops being followed. */
  clearFocusedLineup: () => void;
}

/** The map board's view settings that aren't filters, held in the screen's address as on the website (`pins`, `lineup`). */
export function useMapBoardView(): MapBoardViewState {
  const router = useRouter();
  const { pins, lineup } = useLocalSearchParams<Partial<Record<keyof typeof BOARD_PARAM, string | string[]>>>();
  return {
    pinMode: parsePinMode(pins),
    setPinMode: (mode) => router.setParams({ [BOARD_PARAM.pins]: pinModeParam(mode) }),
    focusedLineupId: slugOrNull(lineup),
    clearFocusedLineup: () => router.setParams({ [BOARD_PARAM.lineup]: undefined }),
  };
}
