/** A failed preparation offers no Try again to a user the server would refuse. */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SessionPreparingPanel from "../SessionPreparingPanel";
import { makeRefinementSession } from "./makeRefinementSession";

vi.mock("@/hooks/useAiEnabled", () => ({ useAiEnabled: () => false }));

vi.mock("@myjobhunter/api-client/store/resumeRefinementApi", () => ({
  useRetryPreparationMutation: () => [vi.fn(), { isLoading: false }],
}));

describe("SessionPreparingPanel for a user outside private testing", () => {
  it("replaces Try again with the notice", () => {
    render(<SessionPreparingPanel session={makeRefinementSession({ status: "failed" })} />);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByText("AI features are in private testing.")).toBeInTheDocument();
  });
});
