import { router, useLocalSearchParams } from "expo-router";
import { useEffect, type RefObject } from "react";
import { FOCUS_CAPTURE, FOCUS_PARAM } from "../constants/widgetLinks";
import type { CaptureParams } from "../types/CaptureParams";
import type { TextInputRef } from "../types/TextInputRef";
import { useActiveScreen } from "./useActiveScreen";

/**
 * A widget link (?focus=1) puts the cursor at the end of whatever is already in the note box, with the keyboard
 * up. It never touches the words: a draft is kept. The param is cleared once used, so the next link counts again.
 */
export function useCaptureLinkFocus(field: RefObject<TextInputRef | null>, draftLength: number): void {
  const params = useLocalSearchParams<CaptureParams>();
  const isActive = useActiveScreen();
  const isRequested = params[FOCUS_PARAM] === FOCUS_CAPTURE;
  useEffect(() => {
    if (!isRequested || !isActive) return;
    field.current?.focus();
    field.current?.setSelection(draftLength, draftLength);
    router.setParams({ [FOCUS_PARAM]: undefined });
  }, [isRequested, isActive, field, draftLength]);
}
