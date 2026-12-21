import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SessionStartPanel from "../SessionStartPanel";

vi.mock("@/hooks/useAiEnabled", () => ({ useAiEnabled: () => false }));

vi.mock("@myjobhunter/api-client/store/resumesApi", () => ({
  resumesApi: { endpoints: { listResumeJobs: { useQueryState: () => ({ data: [{ id: "job-1", status: "complete" }] }) } } },
  useListResumeJobsQuery: () => ({ data: [{ id: "job-1", status: "complete" }], isLoading: false }),
}));

vi.mock("@myjobhunter/api-client/store/resumeRefinementApi", () => ({
  useStartRefinementSessionMutation: () => [vi.fn(), { isLoading: false }],
}));

vi.mock("@/features/resume_refinement/ResumeJobOption", () => ({
  default: ({ radioProps }: { radioProps: { onClick: () => void } }) => (
    <button onClick={radioProps.onClick}>pick resume</button>
  ),
}));

describe("SessionStartPanel for a user outside private testing", () => {
  it("keeps Start off after a resume is picked and says AI is in private testing", async () => {
    render(<MemoryRouter><SessionStartPanel onSessionStarted={vi.fn()} /></MemoryRouter>);
    await userEvent.click(screen.getByText("pick resume"));
    expect(screen.getByRole("button", { name: "Start refinement" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("AI features are in private testing.");
  });
});
