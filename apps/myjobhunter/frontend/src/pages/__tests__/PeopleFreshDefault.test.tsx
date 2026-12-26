/** The People page picks its default filter from fresh data, never from the list cached on the last visit. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useListPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import People from "@/pages/People";

vi.mock("@myjobhunter/api-client/store/peopleApi", () => ({
  useListPeopleQuery: vi.fn(),
  useUpdatePersonMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("@/features/connections/ConnectionsImport", () => ({ default: () => null }));

function person(overrides: Partial<Person> & Pick<Person, "id" | "name">): Person {
  return {
    user_id: "u1",
    company_id: "c1",
    company_name: "Acme",
    application_id: null,
    title: null,
    email: null,
    linkedin_url: null,
    role: null,
    notes: null,
    connection_note: null,
    follow_up_message: null,
    status: "to_contact",
    status_changed_at: null,
    next_follow_up_on: null,
    follow_up_due: false,
    is_first_degree: false,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...overrides,
  };
}

// Last visit nobody was due, so the cached default would be "To contact"; now Sam is due.
const CACHED = [person({ id: "p1", name: "Ada Byron" })];
const FRESH = [person({ id: "p1", name: "Ada Byron" }), person({ id: "p2", name: "Sam Lee", status: "requested", follow_up_due: true })];

function listResult(items: Person[], isFetching: boolean) {
  return { data: { items, total: items.length }, isError: false, isFetching, refetch: vi.fn() } as unknown as ReturnType<typeof useListPeopleQuery>;
}

function renderPeople() {
  return render(
    <MemoryRouter>
      <People />
    </MemoryRouter>,
  );
}

describe("People default filter", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the skeleton, not the cached list's default, while the refetch is in flight", () => {
    vi.mocked(useListPeopleQuery).mockReturnValue(listResult(CACHED, true));
    renderPeople();
    expect(screen.getByRole("status")).toHaveTextContent(MESSAGES.loading);
    expect(screen.queryByRole("group", { name: MESSAGES.filtersLabel })).not.toBeInTheDocument();
    expect(screen.queryByText("Ada Byron")).not.toBeInTheDocument();
  });

  it("opens on Due once the fresh list says someone is due", () => {
    const query = vi.mocked(useListPeopleQuery);
    query.mockReturnValue(listResult(CACHED, true));
    const { rerender } = renderPeople();
    query.mockReturnValue(listResult(FRESH, false));
    rerender(
      <MemoryRouter>
        <People />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /^Due/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Sam Lee")).toBeInTheDocument();
  });

  it("keeps the chosen filter through a later background refetch", () => {
    const query = vi.mocked(useListPeopleQuery);
    query.mockReturnValue(listResult(FRESH, false));
    const { rerender } = renderPeople();
    query.mockReturnValue(listResult(FRESH, true));
    rerender(
      <MemoryRouter>
        <People />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /^Due/ })).toHaveAttribute("aria-pressed", "true");
  });
});
