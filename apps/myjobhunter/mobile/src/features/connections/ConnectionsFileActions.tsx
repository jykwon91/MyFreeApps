import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { ClampedText, LARGE_TEXT_FILE_NAME_LINES, LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import type { ConnectionsFileActionsProps } from "../../types/ConnectionsFileActionsProps";
import ConnectionsImportingNote from "./ConnectionsImportingNote";

/** What to do with the file, by where the import is: choose one, go ahead with it, wait, or send the kept one again. */
export default function ConnectionsFileActions({ controls, earlier, isOtherBusy }: ConnectionsFileActionsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { step, problem, isPicking, isBusy, pick, confirm, cancel } = controls;
  useAnnouncement(problem ?? undefined);
  const alert = problem ? (
    <Text accessibilityRole="alert" style={{ fontSize: fontSize.sm, color: colors.destructiveText }} testID="connections-problem">
      {problem}
    </Text>
  ) : null;

  if (step.kind === "importing") return <ConnectionsImportingNote name={step.name} />;

  if (step.kind === "ready") {
    const fileLine = PHONE.fileLine(step.name, step.sizeText);
    return (
      <View style={{ gap: spacing.sm }} testID="connections-ready">
        <ClampedText ellipsizeMode="middle" largeTextNumberOfLines={LARGE_TEXT_FILE_NAME_LINES} numberOfLines={1} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {fileLine}
        </ClampedText>
        {earlier ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {earlier.importedOn ? PHONE.replaces(earlier.count, earlier.importedOn) : PHONE.replacesUnknownDate(earlier.count)}
          </Text>
        ) : null}
        {alert}
        <LoadingButton disabled={isBusy || isOtherBusy} onPress={confirm}>
          {PHONE.importFile}
        </LoadingButton>
        <LoadingButton disabled={isOtherBusy} isLoading={isPicking} loadingText={PHONE.choosing} onPress={pick} variant="secondary">
          {PHONE.chooseAnother}
        </LoadingButton>
        <LoadingButton disabled={isPicking} onPress={cancel} variant="ghost">
          {MESSAGES.cancel}
        </LoadingButton>
      </View>
    );
  }

  if (step.kind === "unsent") {
    return (
      <View style={{ gap: spacing.sm }} testID="connections-unsent">
        <ClampedText ellipsizeMode="middle" largeTextNumberOfLines={LARGE_TEXT_FILE_NAME_LINES} numberOfLines={1} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {step.name}
        </ClampedText>
        {alert}
        <LoadingButton disabled={isBusy || isOtherBusy} onPress={confirm}>
          {PHONE.retryWithFile}
        </LoadingButton>
        <LoadingButton onPress={cancel} variant="secondary">
          {MESSAGES.cancel}
        </LoadingButton>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {alert}
      <LoadingButton disabled={isOtherBusy} isLoading={isPicking} loadingText={PHONE.choosing} onPress={pick}>
        {earlier ? MESSAGES.replace : MESSAGES.choose}
      </LoadingButton>
    </View>
  );
}
