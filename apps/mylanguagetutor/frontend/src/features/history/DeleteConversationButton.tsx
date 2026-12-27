import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog, LoadingButton, showError, showSuccess } from "@platform/ui";
import { HISTORY_COPY } from "@mylanguagetutor/api-client/constants/historyCopy";
import { useDeleteSessionMutation } from "@mylanguagetutor/api-client/store/sessionsApi";

interface DeleteConversationButtonProps {
  sessionId: string;
}

/** Deletes this conversation for good, after one confirmation; back to the list on success. */
export default function DeleteConversationButton({ sessionId }: DeleteConversationButtonProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const [deleteSession, { isLoading }] = useDeleteSessionMutation();

  async function handleConfirm() {
    try {
      await deleteSession(sessionId).unwrap();
    } catch {
      showError(HISTORY_COPY.deleteFailed);
      setOpen(false);
      return;
    }
    showSuccess(HISTORY_COPY.deleted);
    navigate("/history", { replace: true });
  }

  return (
    <>
      <LoadingButton variant="secondary" className="min-h-[44px]" onClick={() => setOpen(true)} disabled={isLoading}>
        {HISTORY_COPY.delete}
      </LoadingButton>
      <ConfirmDialog
        open={open}
        title={HISTORY_COPY.deleteTitle}
        description={HISTORY_COPY.deleteBody}
        confirmLabel={HISTORY_COPY.deleteConfirm}
        cancelLabel={HISTORY_COPY.deleteKeep}
        variant="danger"
        isLoading={isLoading}
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
