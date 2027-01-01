import { ConfirmDialog } from "@platform/ui";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { useDeleteEntry } from "@/hooks/useDeleteEntry";
import { useEntryFeedback } from "@/hooks/useEntryFeedback";

interface DeleteEntryDialogProps {
  /** The note to delete; null keeps the dialog closed. */
  entry: Entry | null;
  onClose: () => void;
}

/**
 * "Delete this note?", mounted beside the rows rather than in one, so the row
 * going away can't take the dialog (and focus) with it. On close, focus goes
 * to the next row's chip, else the previous one's, else the page's fallback.
 */
export default function DeleteEntryDialog({ entry, onClose }: DeleteEntryDialogProps) {
  const { remove, isDeleting } = useDeleteEntry();
  const { fallbackFocusRef } = useEntryFeedback();

  async function handleConfirm() {
    if (entry !== null && (await remove(entry.id))) onClose();
  }

  return (
    <ConfirmDialog
      open={entry !== null}
      title={ENTRY_COPY.deleteTitle}
      description={ENTRY_COPY.deleteBody}
      confirmLabel={ENTRY_COPY.deleteConfirm}
      variant="destructive"
      isLoading={isDeleting}
      onConfirm={handleConfirm}
      onCancel={onClose}
      fallbackFocusRef={fallbackFocusRef}
    />
  );
}
