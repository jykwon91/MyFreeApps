import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { useCorrectionReport } from "@mylanguagetutor/api-client/hooks/useCorrectionReport";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { ReportCorrectionProps } from "../../types/ReportCorrectionProps";
import TutorBubbleAction from "./TutorBubbleAction";

/** A quiet "Not right?" under a correction: one tap sends it, and it stays "Thanks, noted." once sent. */
export default function ReportCorrection({ turnId, correctionIndex }: ReportCorrectionProps) {
  const { colors, fontSize } = useTheme();
  const { status, report } = useCorrectionReport(turnId, correctionIndex);
  // A live region is read only by TalkBack, so the outcome is announced for both screen readers.
  useAnnouncement(status === "reported" ? PRACTICE_COPY.reportedCorrection : status === "failed" ? PRACTICE_COPY.reportFailed : undefined, status === "failed" ? "assertive" : "polite");
  if (status === "reported") {
    return (
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>
        {PRACTICE_COPY.reportedCorrection}
      </Text>
    );
  }
  return (
    <View>
      <TutorBubbleAction
        disabled={status === "sending"}
        hint={PRACTICE_COPY.reportCorrectionHint}
        label={status === "sending" ? PRACTICE_COPY.reportSending : PRACTICE_COPY.reportCorrection}
        onPress={report}
      />
      {status === "failed" ? (
        <Text accessibilityRole="alert" style={{ color: colors.destructiveText, fontSize: fontSize.xs }}>
          {PRACTICE_COPY.reportFailed}
        </Text>
      ) : null}
    </View>
  );
}
