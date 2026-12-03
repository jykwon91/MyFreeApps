import { useState } from "react";
import { TEXT_SIGNUP_LINK_MESSAGES as MESSAGES } from "@mybookkeeper/api-client/constants/textSignupLink";
import { useCreateSmsSignupLinkMutation } from "@mybookkeeper/api-client/store/rentRemindersApi";
import { textSignupLinkMessage } from "@mybookkeeper/api-client/utils/textSignupLinkMessage";
import { useToast } from "@/shared/hooks/useToast";
import { getApiErrorDetail } from "@/shared/lib/api-error-detail";

export interface CopyTextSignupLink {
  copy: () => Promise<void>;
  isLoading: boolean;
  /** The message, shown to copy by hand when the browser wouldn't take it. */
  uncopiedMessage: string | null;
}

/** Makes the tenant a new sign-up link and puts a ready-to-send message with it on the clipboard. */
export function useCopyTextSignupLink(applicantId: string): CopyTextSignupLink {
  const { showError, showSuccess } = useToast();
  const [createLink, { isLoading }] = useCreateSmsSignupLinkMutation();
  const [uncopiedMessage, setUncopiedMessage] = useState<string | null>(null);

  async function copy(): Promise<void> {
    setUncopiedMessage(null);
    let message: string;
    try {
      const link = await createLink(applicantId).unwrap();
      message = textSignupLinkMessage(link.url);
    } catch (error: unknown) {
      showError(getApiErrorDetail(error, MESSAGES.failed));
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      showSuccess(MESSAGES.copied);
    } catch {
      setUncopiedMessage(message);
      showError(MESSAGES.clipboardFailed);
    }
  }

  return { copy, isLoading, uncopiedMessage };
}
