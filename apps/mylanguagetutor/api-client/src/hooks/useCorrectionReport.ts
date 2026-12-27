import { useState } from "react";
import { useReportCorrectionMutation } from "../store/feedbackApi";
import type { CorrectionReport } from "../types/tutor/correction-report";
import type { ReportStatus } from "../types/tutor/report-status";

function reportStatus(reported: boolean, sending: boolean, failed: boolean): ReportStatus {
  if (reported) return "reported";
  if (sending) return "sending";
  return failed ? "failed" : "idle";
}

/**
 * One correction's "Not right?" report, shared by the web card and the phone card. Once sent it stays
 * reported for as long as the card is on screen, so it can't be sent twice; a failure leaves it ready to
 * try again.
 */
export function useCorrectionReport(turnId: string, correctionIndex: number): CorrectionReport {
  const [sendReport, { isLoading }] = useReportCorrectionMutation();
  const [reported, setReported] = useState(false);
  const [failed, setFailed] = useState(false);

  function report(): void {
    if (isLoading || reported) return;
    setFailed(false);
    sendReport({ turn_id: turnId, correction_index: correctionIndex })
      .unwrap()
      .then(() => setReported(true))
      .catch(() => setFailed(true));
  }

  return { status: reportStatus(reported, isLoading, failed), report };
}
