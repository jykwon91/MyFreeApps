import { TEXT_SIGNUP_LINK_MESSAGES as MESSAGES, TEXT_SIGNUP_STATUS_LABELS } from "@mybookkeeper/api-client/constants/textSignupLink";
import { useCreateSmsSignupLinkMutation } from "@mybookkeeper/api-client/store/rentRemindersApi";
import type { TextSignupStatus } from "@mybookkeeper/api-client/types/sms/text-signup-status";
import { textSignupLinkMessage } from "@mybookkeeper/api-client/utils/textSignupLinkMessage";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { Chip, LoadingButton, useTheme, useToast } from "@platform/mobile";
import { Text, View } from "react-native";
import { TEXT_SIGNUP_STATUS_TONE } from "../../constants/textSignupStatusTone";
import { useCopyText } from "../../lib/useCopyText";

interface TextSignupLinkProps {
  applicantId: string;
  status: TextSignupStatus;
  canWrite: boolean;
}

/** Whether the tenant agreed to texts, and their own sign-up link to send them. */
export default function TextSignupLink({ applicantId, status, canWrite }: TextSignupLinkProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const copyText = useCopyText();
  const [createLink, { isLoading }] = useCreateSmsSignupLinkMutation();

  async function copy(): Promise<void> {
    let message: string;
    try {
      message = textSignupLinkMessage((await createLink(applicantId).unwrap()).url);
    } catch (failure) {
      if (!isCancelledRequest(failure)) showToast(MESSAGES.failed, "error");
      return;
    }
    await copyText(message, MESSAGES.copied, MESSAGES.clipboardFailed);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground, fontWeight: "600" }}>{MESSAGES.heading}</Text>
        <Chip label={TEXT_SIGNUP_STATUS_LABELS[status]} tone={TEXT_SIGNUP_STATUS_TONE[status]} />
      </View>
      {canWrite ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.hint}</Text>
          <LoadingButton isLoading={isLoading} loadingText={MESSAGES.copying} onPress={() => void copy()} variant="secondary">
            {MESSAGES.copy}
          </LoadingButton>
        </>
      ) : null}
    </View>
  );
}
