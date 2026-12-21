/** A user outside private testing gets a notice, never a Run research / Re-run / Retry that would 403. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import CompanyResearchPanel from "../CompanyResearchPanel";

vi.mock("@/hooks/useAiEnabled", () => ({ useAiEnabled: () => false }));

const trigger = vi.fn();
let query: Record<string, unknown>;
let mutationState: Record<string, unknown>;

vi.mock("@myjobhunter/api-client/store/companiesApi", () => ({
  useGetCompanyResearchQuery: () => query,
  useTriggerCompanyResearchMutation: () => [trigger, mutationState],
}));

const NOTICE = "AI features are in private testing.";

describe("CompanyResearchPanel for a user outside private testing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query = { data: undefined, isError: false, error: undefined, isFetching: false, refetch: vi.fn() };
    mutationState = { isLoading: false, isUninitialized: true, isError: false, error: undefined, reset: vi.fn() };
  });

  it("replaces Run research with the notice", () => {
    render(<CompanyResearchPanel companyId="c1" />);
    expect(screen.queryByRole("button", { name: /run research/i })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(NOTICE);
  });

  it("replaces Re-run with the notice when research already exists", () => {
    query = { ...query, data: { id: "r1", status: "ready", last_researched_at: null, sources: [], red_flags: [], green_flags: [] } };
    render(<CompanyResearchPanel companyId="c1" />);
    expect(screen.queryByRole("button", { name: /re-run/i })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(NOTICE);
  });

  it("replaces Retry with the notice after a failed run", () => {
    mutationState = { ...mutationState, isError: true, error: { status: 502, data: { detail: "boom" } } };
    render(<CompanyResearchPanel companyId="c1" />);
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
  });
});
