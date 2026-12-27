import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { useCorrectionReport } from "@mylanguagetutor/api-client/hooks/useCorrectionReport";

interface ReportCorrectionProps {
  turnId: string;
  correctionIndex: number;
}

const REPORT_BUTTON =
  "mt-1 inline-flex min-h-[44px] items-center rounded-md px-1 text-xs text-muted-foreground underline hover:text-foreground disabled:cursor-not-allowed disabled:no-underline";

/** A quiet "Not right?" under a correction: one tap sends it, and it stays "Thanks, noted." once sent. */
export default function ReportCorrection({ turnId, correctionIndex }: ReportCorrectionProps) {
  const { status, report } = useCorrectionReport(turnId, correctionIndex);
  if (status === "reported") {
    return (
      <p role="status" className="mt-1 flex min-h-[44px] items-center px-1 text-xs text-muted-foreground">
        {PRACTICE_COPY.reportedCorrection}
      </p>
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={report}
        disabled={status === "sending"}
        aria-describedby={`report-hint-${turnId}-${correctionIndex}`}
        className={REPORT_BUTTON}
      >
        {status === "sending" ? PRACTICE_COPY.reportSending : PRACTICE_COPY.reportCorrection}
      </button>
      <span id={`report-hint-${turnId}-${correctionIndex}`} hidden>
        {PRACTICE_COPY.reportCorrectionHint}
      </span>
      {status === "failed" && (
        <p role="alert" className="px-1 text-xs text-destructive">
          {PRACTICE_COPY.reportFailed}
        </p>
      )}
    </div>
  );
}
