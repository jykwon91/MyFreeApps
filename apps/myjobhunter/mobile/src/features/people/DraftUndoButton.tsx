import { LoadingButton } from "@platform/mobile";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import type { DraftControlsProps } from "../../types/DraftControlsProps";

/** Puts back the status just marked, here in the sheet: the toast that offers it is behind the sheet and goes in seconds. */
export default function DraftUndoButton({ controls }: DraftControlsProps) {
  const { canUndoMark, isBusy, isUndoing, undoMarked } = controls;
  if (!canUndoMark) return null;
  return (
    <LoadingButton accessibilityHint={PHONE_PEOPLE_MESSAGES.undoHint} disabled={isBusy && !isUndoing} isLoading={isUndoing} loadingText={PHONE_PEOPLE_MESSAGES.undoing} onPress={undoMarked} variant="secondary">
      {PHONE_PEOPLE_MESSAGES.undo}
    </LoadingButton>
  );
}
