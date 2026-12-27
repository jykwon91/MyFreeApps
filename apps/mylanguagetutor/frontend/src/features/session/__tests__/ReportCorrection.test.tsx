import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import type { CorrectionReport } from "@mylanguagetutor/api-client/types/tutor/correction-report";
import CorrectionCard from "@/features/session/CorrectionCard";

const report = vi.fn();
let state: CorrectionReport["status"];
const requested = vi.fn();

vi.mock("@mylanguagetutor/api-client/hooks/useCorrectionReport", () => ({
  useCorrectionReport: (turnId: string, index: number) => {
    requested(turnId, index);
    return { status: state, report };
  },
}));

const CORRECTION = {
  error_span: "soy llamo",
  corrected_span: "me llamo",
  full_corrected_sentence: "Me llamo Sam.",
  error_type: "verb_form",
  severity: "noticeable",
  feedback_move: "recast",
  explanation: "Use me llamo.",
} as const;

function card(turnId: string | null | undefined) {
  return (
    <ul>
      <CorrectionCard correction={CORRECTION} languageName="Spanish" turnId={turnId} index={1} />
    </ul>
  );
}

function renderCard(turnId: string | null | undefined) {
  return render(card(turnId));
}

describe("ReportCorrection on a correction card", () => {
  beforeEach(() => {
    report.mockReset();
    requested.mockReset();
    state = "idle";
  });

  it("offers a quiet 'Not right?' that reports this turn's correction at its position", () => {
    renderCard("turn-9");
    const button = screen.getByRole("button", { name: PRACTICE_COPY.reportCorrection });
    expect(button.className).toContain("min-h-[44px]");
    fireEvent.click(button);
    expect(report).toHaveBeenCalledTimes(1);
    expect(requested).toHaveBeenCalledWith("turn-9", 1);
  });

  it("has nothing to report before the turn has an id", () => {
    renderCard(null);
    expect(screen.queryByRole("button", { name: PRACTICE_COPY.reportCorrection })).toBeNull();
  });

  it("turns into 'Thanks, noted.' once reported, with no button left to tap twice", () => {
    state = "reported";
    renderCard("turn-9");
    expect(screen.getByRole("status")).toHaveTextContent(PRACTICE_COPY.reportedCorrection);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("has the status line in the page before the report is sent, and moves focus to it once reported", () => {
    const { rerender } = renderCard("turn-9");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    state = "reported";
    rerender(card("turn-9"));
    expect(document.activeElement).toBe(screen.getByRole("status"));
  });

  it("leaves focus where the learner has moved it when the report lands later", () => {
    const { rerender } = render(
      <>
        <input aria-label="answer" />
        {card("turn-9")}
      </>,
    );
    screen.getByRole("textbox", { name: "answer" }).focus();
    state = "reported";
    rerender(
      <>
        <input aria-label="answer" />
        {card("turn-9")}
      </>,
    );
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "answer" }));
  });

  it("disables the button while sending, and says when it failed", () => {
    state = "sending";
    const { unmount } = renderCard("turn-9");
    expect(screen.getByRole("button", { name: PRACTICE_COPY.reportSending })).toBeDisabled();
    unmount();
    state = "failed";
    renderCard("turn-9");
    expect(screen.getByRole("alert")).toHaveTextContent(PRACTICE_COPY.reportFailed);
    expect(screen.getByRole("button", { name: PRACTICE_COPY.reportCorrection })).toBeEnabled();
  });
});
