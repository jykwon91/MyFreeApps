/** An open session (even one from before the deploy) offers no AI actions to a user the server refuses. */
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import ActiveSessionView from "../ActiveSessionView";
import { makeRefinementSession } from "./makeRefinementSession";

vi.mock("@/hooks/useAiEnabled", () => ({ useAiEnabled: () => false }));

vi.mock("@myjobhunter/api-client/store/resumeRefinementApi", () => ({
  useCreateTargetFromLineMutation: () => [vi.fn(), { isLoading: false }],
}));

vi.mock("@/features/resume_refinement/ActiveSessionLayout", () => ({
  default: ({ draft, controls }: { draft: ReactNode; controls: ReactNode }) => (
    <div>{draft}{controls}</div>
  ),
}));

vi.mock("@/features/resume_refinement/CurrentDraftPanel", () => ({
  default: ({ onLineClick }: { onLineClick?: unknown }) => (
    <p data-testid="draft" data-clickable={String(onLineClick !== undefined)} />
  ),
}));

vi.mock("@/features/resume_refinement/PendingProposalCard", () => ({
  default: () => <button>Accept</button>,
}));
vi.mock("@/features/resume_refinement/CompletePanel", () => ({ default: () => null }));
vi.mock("@/features/resume_refinement/ResumeRefinementHeader", () => ({ default: () => null }));
vi.mock("@/features/resume_refinement/ConversationHistory", () => ({ default: () => null }));

describe("ActiveSessionView for a user outside private testing", () => {
  it("shows the notice instead of the proposal actions and makes draft lines unclickable", () => {
    render(<ActiveSessionView session={makeRefinementSession({ status: "active" })} onStartNew={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Accept" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("AI features are in private testing.");
    expect(screen.getByTestId("draft")).toHaveAttribute("data-clickable", "false");
  });
});
