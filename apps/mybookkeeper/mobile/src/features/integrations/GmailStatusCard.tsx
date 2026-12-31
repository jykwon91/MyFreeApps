import type { Integration } from "@mybookkeeper/api-client/types/integration/integration";
import type { SyncLog } from "@mybookkeeper/api-client/types/integration/sync-log";
import { getStatusLabel } from "@mybookkeeper/api-client/utils/syncStatusLabel";
import { Banner, LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GMAIL_CONNECT_MESSAGES } from "../../constants/gmailConnect";
import { INTEGRATIONS_MESSAGES as MESSAGES } from "../../constants/integrations";
import type { GmailConnection } from "../../types/GmailConnection";
import type { IntegrationAction } from "../../types/IntegrationAction";
import { timeSince } from "@platform/core/utils/timeSince";
import SyncProgressBar from "./SyncProgressBar";
import { useGmailConnectHint } from "./useGmailConnectHint";

interface GmailStatusCardProps {
  connection: GmailConnection;
  gmail: Integration | undefined;
  /** The newest sync, while it is still running. */
  runningSync: SyncLog | null;
  /** Null for a viewer, who can't connect it. */
  connect: IntegrationAction | null;
}

/** The glance: is Gmail working, when it last ran, and what it is doing right now. */
export default function GmailStatusCard({ connection, gmail, runningSync, connect }: GmailStatusCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  const connectHint = useGmailConnectHint();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {MESSAGES.gmail}
      </Text>
      {connection === "none" ? (
        <>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{MESSAGES.notConnected}</Text>
          <Text style={muted}>{MESSAGES.intro}</Text>
        </>
      ) : null}
      {connection === "reauth" ? (
        <>
          <Banner message={MESSAGES.needsReauth} />
          <Text style={muted}>{MESSAGES.needsReauthBody}</Text>
        </>
      ) : null}
      {connection === "connected" ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
          {MESSAGES.connected} · {MESSAGES.lastSynced(gmail?.last_synced_at ? timeSince(gmail.last_synced_at) : null)}
        </Text>
      ) : null}
      {runningSync ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{getStatusLabel(runningSync)}</Text>
          {runningSync.emails_total > 0 ? <SyncProgressBar done={runningSync.emails_done} total={runningSync.emails_total} /> : null}
        </View>
      ) : null}
      {connection !== "connected" && connect ? (
        <LoadingButton
          accessibilityHint={connectHint}
          isLoading={connect.isBusy}
          loadingText={GMAIL_CONNECT_MESSAGES.opening}
          onPress={() => void connect.run()}
        >
          {connection === "none" ? GMAIL_CONNECT_MESSAGES.connect : GMAIL_CONNECT_MESSAGES.reconnect}
        </LoadingButton>
      ) : null}
    </View>
  );
}
