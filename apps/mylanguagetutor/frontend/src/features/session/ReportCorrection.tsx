import { useEffect, useRef } from "react";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { useCorrectionReport } from "@mylanguagetutor/api-client/hooks/useCorrectionReport";

interface ReportCorrectionProps {
  turnId: string;
  correctionIndex: number;
}

const REPORT_BUTTON =
  "mt-1 inline-flex min-h-[44px] items-center rounded-md px-1 text-xs text-muted-foreground underline hover:text-foreground disabled:cursor-not-allowed disabled:no-underline";

/**
 * A quiet "Not right?" under a correction: one tap sends it, and it stays "Thanks, noted." once sent. The status
 * line is always in the page, so a screen reader hears the text arrive, and it takes focus when the button that
 * disappears leaves it nowhere, so keyboard users aren't dropped at the top of the page.
 */
export default function ReportCorrection({ turnId, correctionIndex }: ReportCorrectionProps) {
  const { status, report } = useCorrectionReport(turnId, correctionIndex);
  const confirmation = useRef<HTMLParagraphElement>(null);
  const reported = status === "reported";
  useEffect(() => {
    // Only when focus was lost with the button; never pull it from a field the learner has moved on to.
    if (reported && (!document.activeElement || document.activeElement === document.body)) confirmation.current?.focus();
  }, [reported]);
  return (
    <div>
      {!reported && (
        <button
          type="button"
          onClick={report}
          disabled={status === "sending"}
          aria-describedby={`report-hint-${turnId}-${correctionIndex}`}
          className={REPORT_BUTTON}
        >
          {status === "sending" ? PRACTICE_COPY.reportSending : PRACTICE_COPY.reportCorrection}
        </button>
      )}
      <span id={`report-hint-${turnId}-${correctionIndex}`} hidden>
        {PRACTICE_COPY.reportCorrectionHint}
      </span>
      <p
        ref={confirmation}
        role="status"
        tabIndex={-1}
        className={reported ? "mt-1 flex min-h-[44px] items-center px-1 text-xs text-muted-foreground outline-none" : "sr-only"}
      >
        {reported ? PRACTICE_COPY.reportedCorrection : ""}
      </p>
      {status === "failed" && (
        <p role="alert" className="px-1 text-xs text-destructive">
          {PRACTICE_COPY.reportFailed}
        </p>
      )}
    </div>
  );
}
