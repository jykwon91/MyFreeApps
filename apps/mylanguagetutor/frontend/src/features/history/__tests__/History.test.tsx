import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HISTORY_COPY } from "@mylanguagetutor/api-client/constants/historyCopy";
import type { TutorSession } from "@mylanguagetutor/api-client/types/tutor/tutor-session";
import type { TutorSessionDetail } from "@mylanguagetutor/api-client/types/tutor/tutor-session-detail";
import type { TutorSessionList } from "@mylanguagetutor/api-client/types/tutor/tutor-session-list";
import HistoryList from "@/features/history/HistoryList";
import PastConversation from "@/features/history/PastConversation";

const refetch = vi.fn();
const deleteSession = vi.fn();
const showError = vi.fn();
let list: { data: TutorSessionList | undefined; isError: boolean };
let detail: { data: TutorSessionDetail | undefined; error: { status: number } | undefined };

vi.mock("@mylanguagetutor/api-client/store/sessionsApi", () => ({
  useListSessionsQuery: () => ({ ...list, refetch }),
  useGetSessionQuery: () => ({ ...detail, refetch }),
  useDeleteSessionMutation: () => [(id: string) => ({ unwrap: () => deleteSession(id) }), { isLoading: false }],
}));
vi.mock("@mylanguagetutor/api-client/store/dataRetentionApi", () => ({
  useGetDataRetentionQuery: () => ({ data: { transcript_retention_days: 90 } }),
}));
vi.mock("@mylanguagetutor/api-client/store/catalogApi", () => ({
  useListLanguagesQuery: () => ({ data: [{ code: "es", display_name: "Spanish" }] }),
  useListScenariosQuery: () => ({ data: [{ slug: "cafe", title: "At the cafe" }] }),
}));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: (message: string) => showError(message),
  showSuccess: vi.fn(),
}));

const SESSION: TutorSession = {
  id: "s1",
  language_code: "es",
  scenario_slug: "cafe",
  level: "beginner",
  status: "ended",
  turn_count: 2,
  created_at: "2026-12-20T15:30:00Z",
  updated_at: "2026-12-20T15:40:00Z",
  ended_at: "2026-12-20T15:40:00Z",
};
const DETAIL: TutorSessionDetail = {
  ...SESSION,
  turns: [
    {
      id: "t1",
      seq: 1,
      status: "complete",
      learner_text: "Yo quiero un café",
      reply_text: "¡Claro!",
      corrections: {
        items: [{ error_span: "Yo quiero", corrected_span: "Quisiera", full_corrected_sentence: "Quisiera un café", error_type: "lexical", severity: "minor", feedback_move: "recast", explanation: "Softer when ordering." }],
        retry_prompt: null,
        scenario_state: { goals_met: [0], complete: false },
      },
      translation_text: "Sure!",
      created_at: "2026-12-20T15:31:00Z",
    },
    { id: "t2", seq: 2, status: "partial", learner_text: "Gracias", reply_text: "De na", corrections: null, translation_text: null, created_at: "2026-12-20T15:32:00Z" },
  ],
};

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/history" element={<HistoryList />} />
        <Route path="/history/:id" element={<PastConversation sessionId="s1" />} />
        <Route path="/scenarios" element={<p>scenarios page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HistoryList", () => {
  beforeEach(() => {
    refetch.mockReset();
    list = { data: { items: [SESSION, { ...SESSION, id: "s2", status: "active", turn_count: 1 }], total: 2, limit: 100, offset: 0 }, isError: false };
  });

  it("lists each conversation with its title, turn count and an unfinished mark, never a mistake count", () => {
    renderAt("/history");
    const rows = screen.getAllByRole("link");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("At the cafe");
    expect(rows[0]).toHaveTextContent("2 turns");
    expect(rows[0]).toHaveAttribute("href", "/history/s1");
    expect(rows[1]).toHaveTextContent(HISTORY_COPY.unfinished);
    expect(screen.queryByText(/mistake|correction/i)).toBeNull();
    expect(screen.getByText(/deleted after 90 days/)).toBeInTheDocument();
  });

  it("shows a skeleton while loading and an error with a working retry", () => {
    list = { data: undefined, isError: false };
    const { unmount } = renderAt("/history");
    expect(screen.getByRole("status")).toBeInTheDocument();
    unmount();
    list = { data: undefined, isError: true };
    renderAt("/history");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("invites a first conversation when there are none, and says when only the newest are shown", () => {
    list = { data: { items: [], total: 0, limit: 100, offset: 0 }, isError: false };
    const { unmount } = renderAt("/history");
    fireEvent.click(screen.getByRole("button", { name: HISTORY_COPY.startPracticing }));
    expect(screen.getByText("scenarios page")).toBeInTheDocument();
    unmount();
    list = { data: { items: [SESSION], total: 250, limit: 100, offset: 0 }, isError: false };
    renderAt("/history");
    expect(screen.getByText(HISTORY_COPY.showingNewest(1))).toBeInTheDocument();
  });
});

describe("PastConversation", () => {
  beforeEach(() => {
    deleteSession.mockReset();
    showError.mockReset();
    detail = { data: DETAIL, error: undefined };
  });

  it("shows the transcript with its corrections, and no corrections for a cut-off turn", () => {
    renderAt("/history/s1");
    expect(screen.getByRole("heading", { name: "At the cafe" })).toBeInTheDocument();
    expect(screen.getByText("Yo quiero un café")).toBeInTheDocument();
    expect(screen.getByText("Softer when ordering.")).toBeInTheDocument();
    expect(screen.getByText("Gracias")).toBeInTheDocument();
    expect(screen.getAllByRole("list", { name: "Suggestions" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /replay/i })).toBeNull();
  });

  it("says so for a conversation that is gone", () => {
    detail = { data: undefined, error: { status: 404 } };
    renderAt("/history/s1");
    expect(screen.getByRole("heading", { name: HISTORY_COPY.notFound })).toBeInTheDocument();
  });

  it("deletes only after confirmation, then returns to the list", async () => {
    deleteSession.mockResolvedValue(undefined);
    renderAt("/history/s1");
    fireEvent.click(screen.getByRole("button", { name: HISTORY_COPY.delete }));
    expect(deleteSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: HISTORY_COPY.deleteConfirm }));
    await waitFor(() => expect(deleteSession).toHaveBeenCalledWith("s1"));
    expect(await screen.findByRole("heading", { name: HISTORY_COPY.heading })).toBeInTheDocument();
  });

  it("keeps the conversation and tells the learner when the delete fails", async () => {
    deleteSession.mockRejectedValue(new Error("boom"));
    renderAt("/history/s1");
    fireEvent.click(screen.getByRole("button", { name: HISTORY_COPY.delete }));
    fireEvent.click(screen.getByRole("button", { name: HISTORY_COPY.deleteConfirm }));
    await waitFor(() => expect(showError).toHaveBeenCalledWith(HISTORY_COPY.deleteFailed));
    expect(screen.getByRole("heading", { name: "At the cafe" })).toBeInTheDocument();
  });
});
