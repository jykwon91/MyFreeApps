import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkedInConnection } from "@myjobhunter/api-client/types/linkedin-connection/linkedin-connection";
import CompanyConnections from "../CompanyConnections";

const summary = vi.fn();
const list = vi.fn();
const track = vi.fn();

vi.mock("@myjobhunter/api-client/store/linkedinConnectionsApi", () => ({
  useGetLinkedInSummaryQuery: () => ({ refetch: vi.fn(), ...summary() }),
  useListCompanyConnectionsQuery: (_id: string, options: { skip: boolean }) =>
    options.skip ? {} : { refetch: vi.fn(), ...list() },
  useTrackLinkedInConnectionMutation: () => [(arg: unknown) => ({ unwrap: () => track(arg) }), { isLoading: false }],
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return { ...actual, showSuccess: vi.fn(), showError: vi.fn() };
});

function connection(n: number, fields: Partial<LinkedInConnection> = {}): LinkedInConnection {
  return {
    id: `c${n}`, first_name: `Person${n}`, last_name: "Example", profile_url: null, company: "Acme",
    position: "Engineer", connected_on: null, person_id: null, ...fields,
  };
}

function show(applicationId?: string) {
  return render(<CompanyConnections companyId="co1" companyName="Acme" applicationId={applicationId} />);
}

describe("CompanyConnections", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    summary.mockReturnValue({ data: { count: 3, imported_at: "2026-12-01T00:00:00Z" } });
    track.mockResolvedValue({});
  });
  afterEach(cleanup);

  it("shows nothing without an import", () => {
    summary.mockReturnValue({ data: { count: 0, imported_at: null } });
    expect(show().container.innerHTML).toBe("");
    expect(list).not.toHaveBeenCalled();
  });

  it("shows nothing when nobody works there", () => {
    list.mockReturnValue({ currentData: { items: [], total: 0 } });
    expect(show().container.innerHTML).toBe("");
  });

  it("offers Track, linked to the application, and marks those already saved", async () => {
    list.mockReturnValue({ currentData: { items: [connection(1), connection(2, { person_id: "p2" })], total: 2 } });
    show("app1");
    expect(screen.getByRole("group", { name: "People you already know at Acme" })).toBeTruthy();
    expect(screen.getByText("Tracked")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Track Person2 Example" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Track Person1 Example" }));
    await waitFor(() => expect(track).toHaveBeenCalledWith({ id: "c1", request: { company_id: "co1", application_id: "app1" } }));
  });

  it("holds back a long list until asked", () => {
    list.mockReturnValue({ currentData: { items: Array.from({ length: 12 }, (_, n) => connection(n)), total: 12 } });
    show();
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Show all 12" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
  });

  it("says when the list can't be loaded", () => {
    list.mockReturnValue({ isError: true, isFetching: false });
    show();
    expect(screen.getByText("I couldn't check your connections here.")).toBeTruthy();
  });
});
