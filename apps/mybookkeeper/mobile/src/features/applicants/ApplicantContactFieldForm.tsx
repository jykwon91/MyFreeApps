import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import type { FieldPreset } from "@platform/mobile";
import { FormField, LoadingButton, useDiscardPrompt, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import type { ContactFieldMessages } from "../../types/ContactFieldMessages";
import { contactFieldFailure } from "./applicantFailures";

const UNPROCESSABLE = 422;

interface ApplicantContactFieldFormProps {
  initial: string | null;
  messages: ContactFieldMessages;
  preset: FieldPreset;
  isSaving: boolean;
  /** Saves `next` (null removes it); rejects with the request's error. */
  save: (next: string | null) => Promise<void>;
  onSaved: (next: string | null) => void;
  onCancel: () => void;
}

/** Adds, changes or removes one of a tenant's contact details. */
export default function ApplicantContactFieldForm({
  initial,
  messages,
  preset,
  isSaving,
  save,
  onSaved,
  onCancel,
}: ApplicantContactFieldFormProps) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const [draft, setDraft] = useState(initial ?? "");
  const [error, setError] = useState<string | undefined>(undefined);

  // Only a changed value is worth asking about; opening the editor and backing out is free.
  useDiscardPrompt(draft.trim() !== (initial ?? ""), isSaving);

  async function submit(): Promise<void> {
    const next = draft.trim() || null;
    setError(undefined);
    try {
      await save(next);
      showToast(next ? messages.saved : messages.removed);
      onSaved(next);
    } catch (failure) {
      if (isCancelledRequest(failure)) return;
      if (httpStatus(failure) === UNPROCESSABLE) setError(messages.invalid);
      else showToast(contactFieldFailure(failure, messages.failed), "error");
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <FormField
        {...preset}
        editable={!isSaving}
        error={error}
        label={messages.label}
        onChangeText={setDraft}
        onSubmitEditing={() => void submit()}
        value={draft}
      />
      <LoadingButton isLoading={isSaving} loadingText={messages.saving} onPress={() => void submit()}>
        {messages.save}
      </LoadingButton>
      <LoadingButton disabled={isSaving} onPress={onCancel} variant="ghost">
        {messages.cancel}
      </LoadingButton>
    </View>
  );
}
