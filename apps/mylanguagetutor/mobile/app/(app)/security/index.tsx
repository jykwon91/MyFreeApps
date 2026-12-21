import { useGetDataRetentionQuery } from "@mylanguagetutor/api-client/store/dataRetentionApi";
import { transcriptRetentionNotice } from "@mylanguagetutor/api-client/utils/transcriptRetentionNotice";
import { SECURITY_MESSAGES, SecurityScreen, useRefocusSignal } from "@platform/mobile";
import { router, Stack } from "expo-router";
import { useMemo } from "react";
import { API_BASE_URL } from "../../../src/constants/api";
import { DATA_EXPORT_FILE_PREFIX } from "../../../src/constants/dataExport";
import {
  DELETE_ACCOUNT_ROUTE,
  SECURITY_BACK_TITLE,
  SECURITY_CONTENT,
  SECURITY_INTRO_DISMISSED_KEY,
  SECURITY_TURN_ON_ROUTE,
} from "../../../src/constants/security";
import { session } from "../../../src/lib/session";

export default function SecurityRoute() {
  // The screen has already loaded on first focus. After that, turning on may have changed it.
  const reloadSignal = useRefocusSignal();
  const { data: dataRetention } = useGetDataRetentionQuery();
  // The export line gains how long transcripts are kept once the backend has said.
  const content = useMemo(
    () =>
      dataRetention
        ? { ...SECURITY_CONTENT, exportDescription: `${SECURITY_CONTENT.exportDescription} ${transcriptRetentionNotice(dataRetention.transcript_retention_days)}` }
        : SECURITY_CONTENT,
    [dataRetention],
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SECURITY_MESSAGES.screenTitle, headerBackTitle: SECURITY_BACK_TITLE }} />
      <SecurityScreen
        content={content}
        dataExport={{ apiBaseUrl: API_BASE_URL, session, filePrefix: DATA_EXPORT_FILE_PREFIX }}
        introDismissedKey={SECURITY_INTRO_DISMISSED_KEY}
        onDeleteAccount={() => router.push(DELETE_ACCOUNT_ROUTE)}
        onTurnOn={() => router.push(SECURITY_TURN_ON_ROUTE)}
        reloadSignal={reloadSignal}
      />
    </>
  );
}
