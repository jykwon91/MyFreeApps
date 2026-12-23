import { nextStage } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";
import { useCallback, useContext, useEffect, useRef, useState, type ComponentRef } from "react";
import type { View } from "react-native";
import { ScrollBackContext } from "../features/wow/shared/ScrollBackContext";

interface RaidStageOpen {
  /** The one stage that is open; null when none is. */
  open: string | null;
  /** Opens a stage, shutting the rest and bringing its header to the top, or shuts it. */
  setOpen: (id: string, isOpen: boolean) => void;
  /** Holds a stage's box, to bring it to the top when it opens. */
  boxRef: (id: string) => (node: ComponentRef<typeof View> | null) => void;
}

/**
 * Which of the stages is open: one at a time, starting with the next one to do. A tick that finishes the open stage leaves it open, and
 * a stage is never opened for the player after that. Asking for the stage that is already open (the summary's "Go to it") still brings it to the top. "The next one to do" is worked out once `isSettled` (the plan the Gear and Enchants counts
 * come from has loaded or failed), so a count still on its way doesn't pick the wrong stage. Mount it per raid: another raid starts over.
 */
export function useRaidStageOpen(stages: readonly RaidPrepStage[], isSettled: boolean): RaidStageOpen {
  const scrollBack = useContext(ScrollBackContext);
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [first, setFirst] = useState<string | null | undefined>(undefined);
  if (first === undefined && isSettled) setFirst(nextStage(stages)?.id ?? null);
  const open = chosen !== undefined ? chosen : (first ?? null);
  const toTop = useRef<string | null>(null);
  const [asked, setAsked] = useState(0);
  const boxes = useRef(new Map<string, ComponentRef<typeof View>>());
  const setters = useRef(new Map<string, (node: ComponentRef<typeof View> | null) => void>());

  // After the render that opened it, so the stage that was open has shut and the header is where it will stay.
  useEffect(() => {
    const id = toTop.current;
    toTop.current = null;
    const box = id === null ? undefined : boxes.current.get(id);
    if (box) scrollBack(box);
  }, [open, asked, scrollBack]);

  const setOpen = useCallback((id: string, isOpen: boolean) => {
    setChosen(isOpen ? id : null);
    toTop.current = isOpen ? id : null;
    if (isOpen) setAsked((count) => count + 1);
  }, []);
  const boxRef = useCallback((id: string) => {
    const known = setters.current.get(id);
    if (known) return known;
    const made = (node: ComponentRef<typeof View> | null) => {
      if (node) boxes.current.set(id, node);
      else boxes.current.delete(id);
    };
    setters.current.set(id, made);
    return made;
  }, []);
  return { open, setOpen, boxRef };
}
