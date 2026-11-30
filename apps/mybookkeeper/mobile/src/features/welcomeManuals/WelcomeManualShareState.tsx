import { WELCOME_MANUAL_SHARE_PAUSED_MESSAGES as PAUSED } from "@mybookkeeper/api-client/constants/welcomeManualSharePaused";
import { Banner, LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { WELCOME_MANUAL_SHARE_MESSAGES as MESSAGES } from "../../constants/welcomeManualForms";
import { WELCOME_MANUAL_SHARE_DOING as DOING } from "../../constants/welcomeManualShareDoing";
import { askOnce } from "../../lib/askOnce";
import type { WelcomeManualShareStateProps } from "../../types/WelcomeManualShareStateProps";
import HiddenNumber from "../shell/HiddenNumber";
import { manualShareLink } from "./welcomeManualDisplay";

/**
 * A manual's share link as it stands. A link paused by too many wrong codes no longer opens, so it and its code
 * are hidden behind the pause notice and "Make a new link".
 */
export default function WelcomeManualShareState({ manual, share, canWrite, asking, onCopy, onSend }: WelcomeManualShareStateProps) {
  const { colors, spacing, fontSize } = useTheme();
  const token = manual.share_token;
  const pin = manual.share_pin;

  if (!token) {
    return (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{MESSAGES.off}</Text>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{MESSAGES.offBody}</Text>
        {canWrite ? (
          <LoadingButton isLoading={share.isBusy} loadingText={MESSAGES.enabling} onPress={() => void share.enable()}>
            {MESSAGES.enable}
          </LoadingButton>
        ) : null}
      </View>
    );
  }

  const stopSharing = (
    <LoadingButton
      disabled={share.isBusy}
      isLoading={share.doing === DOING.revoke}
      loadingText={MESSAGES.working}
      onPress={() => askOnce(asking, MESSAGES.revokeTitle, MESSAGES.revokeBody, { text: MESSAGES.revokeConfirm, style: "destructive", onPress: () => void share.revoke() })}
      variant="destructive"
    >
      {MESSAGES.revoke}
    </LoadingButton>
  );

  if (manual.share_paused) {
    return (
      <>
        <Banner message={PAUSED.banner} tone="info" />
        {canWrite ? (
          <View style={{ gap: spacing.sm }}>
            <LoadingButton
              disabled={share.isBusy}
              isLoading={share.doing === DOING.newLink}
              loadingText={PAUSED.making}
              onPress={() => void share.newLink()}
            >
              {PAUSED.makeNewLink}
            </LoadingButton>
            {stopSharing}
          </View>
        ) : null}
      </>
    );
  }

  return (
    <>
      <View style={{ gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.link}</Text>
        <Text selectable style={{ fontSize: fontSize.md, color: colors.foreground }}>{manualShareLink(token)}</Text>
      </View>
      {pin ? <HiddenNumber label={MESSAGES.code} value={pin} /> : null}
      <View style={{ gap: spacing.sm }}>
        <LoadingButton onPress={() => onSend(token)}>{MESSAGES.send}</LoadingButton>
        <LoadingButton onPress={() => onCopy(manualShareLink(token), MESSAGES.copiedLink)} variant="secondary">{MESSAGES.copyLink}</LoadingButton>
        {pin ? <LoadingButton onPress={() => onCopy(pin, MESSAGES.copiedCode)} variant="secondary">{MESSAGES.copyCode}</LoadingButton> : null}
      </View>
      {canWrite ? (
        <View style={{ gap: spacing.sm }}>
          <LoadingButton
            disabled={share.isBusy}
            isLoading={share.doing === DOING.newCode}
            loadingText={MESSAGES.working}
            onPress={() => askOnce(asking, MESSAGES.newCodeTitle, MESSAGES.newCodeBody, { text: MESSAGES.newCodeConfirm, onPress: () => void share.newCode() })}
            variant="secondary"
          >
            {MESSAGES.newCode}
          </LoadingButton>
          {stopSharing}
        </View>
      ) : null}
    </>
  );
}
