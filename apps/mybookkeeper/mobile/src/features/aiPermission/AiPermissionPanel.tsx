import { useGetIntegrationsQuery } from "@mybookkeeper/api-client/store/integrationsApi";
import { Banner, InAppLink, LoadingButton, useTheme, useToast } from "@platform/mobile";
import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import {
  AI_PERMISSION_ALLOWED_STATE,
  AI_PERMISSION_ALLOWED_TITLE,
  AI_PERMISSION_ASK_TITLE,
  AI_PERMISSION_ASKED_AGAIN,
  AI_PERMISSION_DATA_KINDS,
  AI_PERMISSION_GMAIL_STILL_READ,
  AI_PERMISSION_LIMITS,
  AI_PERMISSION_NOT_ALLOWED_STATE,
  AI_PERMISSION_NOT_COVERED,
  AI_PERMISSION_OPEN_INTEGRATIONS,
  AI_PERMISSION_STOPPED,
  AI_PERMISSION_STOPPED_GMAIL,
  AI_PERMISSION_WHAT_IS_SENT,
} from "../../constants/aiPermission";
import { INTEGRATIONS_LINK } from "../../constants/home";
import { PRIVACY_ROUTE } from "../../constants/legal";
import type { AppDispatch, RootState } from "../../lib/store";
import { drainUploadQueue } from "../capture/drainUploadQueue";
import { pendingUploads } from "../capture/uploadQueueFiles";
import { allowAi, stopAi } from "./aiPermission";
import { isGmailBeingRead } from "./isGmailBeingRead";
import { useAiPermissionState } from "./useAiPermissionState";
import { waitingFilesMessage } from "./waitingFilesMessage";

interface AiPermissionPanelProps {
  onAllowed?: () => void;
  onNotNow: () => void;
}

export default function AiPermissionPanel({ onAllowed, onNotNow }: AiPermissionPanelProps) {
  const { colors, fontSize, spacing } = useTheme();
  const { showToast } = useToast();
  const dispatch = useDispatch<AppDispatch>();
  const workspaceId = useSelector((state: RootState) => state.workspace.activeId);
  const permission = useAiPermissionState();
  const isAllowed = permission === "allowed";
  const { data: integrations } = useGetIntegrationsQuery();
  const isGmailRead = isGmailBeingRead(integrations);
  const waitingCount = workspaceId && !isAllowed ? pendingUploads(workspaceId).length : 0;

  function allow(): void {
    try {
      allowAi();
    } catch {
      showToast("I couldn't save that, so nothing was sent. Want to try again?", "error");
      return;
    }
    void dispatch(drainUploadQueue());
    onAllowed?.();
  }

  function stop(): void {
    try {
      stopAi();
      showToast(isGmailRead ? AI_PERMISSION_STOPPED_GMAIL : AI_PERMISSION_STOPPED, "success");
    } catch {
      showToast("I couldn't change that, so it's still on. Want to try again?", "error");
    }
  }

  const closingParagraphs = [
    AI_PERMISSION_LIMITS,
    isAllowed ? AI_PERMISSION_ALLOWED_STATE : AI_PERMISSION_NOT_ALLOWED_STATE,
    AI_PERMISSION_NOT_COVERED,
  ];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1 }}
      >
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }}>
          {isAllowed ? AI_PERMISSION_ALLOWED_TITLE : AI_PERMISSION_ASK_TITLE}
        </Text>
        {waitingCount > 0 ? <Banner message={waitingFilesMessage(waitingCount)} tone="success" /> : null}
        {permission === "outdated" ? <Banner message={AI_PERMISSION_ASKED_AGAIN} tone="info" /> : null}
        <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{AI_PERMISSION_WHAT_IS_SENT}</Text>
        {AI_PERMISSION_DATA_KINDS.map((kind) => (
          <Text key={kind} style={{ color: colors.foreground, fontSize: fontSize.md, paddingLeft: spacing.md }}>
            {`\u2022 ${kind}`}
          </Text>
        ))}
        {closingParagraphs.map((paragraph) => (
          <Text key={paragraph} style={{ color: colors.foreground, fontSize: fontSize.md }}>
            {paragraph}
          </Text>
        ))}
        {isGmailRead && !isAllowed ? (
          <>
            <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{AI_PERMISSION_GMAIL_STILL_READ}</Text>
            <InAppLink label={AI_PERMISSION_OPEN_INTEGRATIONS} onPress={() => router.push(INTEGRATIONS_LINK)} />
          </>
        ) : null}
        <InAppLink label="Read the privacy policy" onPress={() => router.push(PRIVACY_ROUTE)} />
      </ScrollView>
      <View style={{ gap: spacing.sm, padding: spacing.lg }}>
        {isAllowed ? (
          <LoadingButton onPress={stop} variant="secondary">
            Stop sending
          </LoadingButton>
        ) : (
          <>
            <LoadingButton onPress={allow}>Allow</LoadingButton>
            <LoadingButton onPress={onNotNow} variant="secondary">
              Not now
            </LoadingButton>
          </>
        )}
      </View>
    </View>
  );
}
