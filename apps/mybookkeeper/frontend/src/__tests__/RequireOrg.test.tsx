import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "@/shared/store/baseApi";
import organizationReducer from "@/shared/store/organizationSlice";
import RequireOrg from "@/shared/components/RequireOrg";
import { useOrgRole } from "@/shared/hooks/useOrgRole";
import type { OrgRole } from "@mybookkeeper/api-client/types/organization/OrgRole";

vi.mock("@mybookkeeper/api-client/store/organizationsApi", () => ({
  useListOrganizationsQuery: vi.fn(),
}));

// Answered unless a test says otherwise, so the pages open.
vi.mock("@mybookkeeper/api-client/store/taxProfileApi", () => ({
  useGetTaxProfileQuery: vi.fn().mockReturnValue({
    data: { id: "p1", organization_id: "org-1", tax_situations: [], dependents_count: 0, onboarding_completed: true },
    isLoading: false,
  }),
}));

vi.mock("@/app/features/organizations/CreateOrgPrompt", () => ({
  default: () => <div data-testid="create-org-prompt">Create your organization</div>,
}));

import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { useGetTaxProfileQuery } from "@mybookkeeper/api-client/store/taxProfileApi";

const seenRoles: (OrgRole | null)[] = [];

function RoleProbe() {
  const role = useOrgRole();
  seenRoles.push(role);
  return <div data-testid="role-probe">{role}</div>;
}

function createStore(activeOrgId: string | null = null) {
  return configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      organization: organizationReducer,
    },
    preloadedState: { organization: { activeOrgId, organizations: [] } },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
}

function renderWithProviders(
  queryState: Record<string, unknown>,
  options: { activeOrgId?: string | null; children?: React.ReactNode } = {},
) {
  vi.mocked(useListOrganizationsQuery).mockReturnValue(
    queryState as unknown as ReturnType<typeof useListOrganizationsQuery>,
  );

  return render(
    <Provider store={createStore(options.activeOrgId ?? null)}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route
            path="/"
            element={
              <RequireOrg>
                {options.children ?? <div data-testid="protected-content">Protected</div>}
              </RequireOrg>
            }
          />
          <Route path="/login" element={<div data-testid="login-page">Login</div>} />
          <Route path="/onboarding" element={<div data-testid="onboarding-page">Onboarding</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe("RequireOrg", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows skeleton during initial load", () => {
    renderWithProviders({
      data: undefined,
      isLoading: true,
      isError: false,
      error: undefined,
      refetch: vi.fn(),
    });

    expect(screen.getByRole("status")).toHaveTextContent("Loading your workspace…");
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
  });

  it("shows CreateOrgPrompt when user has no organizations", () => {
    renderWithProviders({
      data: [],
      isLoading: false,
      isError: false,
      error: undefined,
      refetch: vi.fn(),
    });

    expect(screen.getByTestId("create-org-prompt")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
    // Shown in place of Layout, so it is the page's one main landmark.
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toContainElement(screen.getByTestId("create-org-prompt"));
  });

  it("renders children when organizations exist", () => {
    renderWithProviders({
      data: [{ id: "org-1", name: "Test Org", org_role: "owner" as const, is_demo: false }],
      isLoading: false,
      isError: false,
      error: undefined,
      refetch: vi.fn(),
    });

    expect(screen.getByTestId("protected-content")).toBeInTheDocument();
  });

  it("only renders pages once the member's role is known, even with a remembered workspace", () => {
    seenRoles.length = 0;

    renderWithProviders(
      {
        data: [{ id: "org-1", name: "Test Org", org_role: "viewer" as const, is_demo: false, created_at: "2026-01-01T00:00:00Z" }],
        isLoading: false,
        isError: false,
        error: undefined,
        refetch: vi.fn(),
      },
      { activeOrgId: "org-1", children: <RoleProbe /> },
    );

    expect(screen.getByTestId("role-probe")).toHaveTextContent("viewer");
    expect(seenRoles.length).toBeGreaterThan(0);
    expect(seenRoles).not.toContain(null);
  });

  // ── Regression: 401 error must redirect to login, not show CreateOrgPrompt ──

  it("redirects to /login on 401 API error instead of showing CreateOrgPrompt", () => {
    renderWithProviders({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { status: 401, data: "Unauthorized" },
      refetch: vi.fn(),
    });

    expect(screen.getByTestId("login-page")).toBeInTheDocument();
    expect(screen.queryByTestId("create-org-prompt")).not.toBeInTheDocument();
  });

  // ── Regression: non-401 errors show error state with retry, not CreateOrgPrompt ──

  it("shows error state with retry button on non-401 API error", () => {
    renderWithProviders({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { status: 500, data: "Internal Server Error" },
      refetch: vi.fn(),
    });

    expect(screen.getByText("Something went wrong loading your organizations.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByTestId("create-org-prompt")).not.toBeInTheDocument();
    // Shown in place of Layout, so it is the page's one main landmark.
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("button", { name: "Try again" }));
  });

  it("calls refetch when Try again button is clicked", async () => {
    const refetch = vi.fn();
    vi.mocked(useListOrganizationsQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { status: 500, data: "Internal Server Error" },
      refetch,
    } as unknown as ReturnType<typeof useListOrganizationsQuery>);

    render(
      <Provider store={createStore()}>
        <MemoryRouter>
          <RequireOrg>
            <div>Protected</div>
          </RequireOrg>
        </MemoryRouter>
      </Provider>,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(refetch).toHaveBeenCalledOnce();
  });

  it("shows error state on network error (no status code)", () => {
    renderWithProviders({
      data: undefined,
      isLoading: false,
      isError: true,
      error: { status: undefined, data: "Network Error" },
      refetch: vi.fn(),
    });

    expect(screen.getByText("Something went wrong loading your organizations.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByTestId("create-org-prompt")).not.toBeInTheDocument();
  });

  // ── Regression: a retry in flight must not read as "no organizations" ──
  // RTK clears isError while a failed query is refetched but keeps `error`,
  // with no data yet.

  it("holds the error state with Try again busy while a retry runs", () => {
    renderWithProviders({
      data: undefined,
      isLoading: false,
      isFetching: true,
      isError: false,
      error: { status: 500, data: "Internal Server Error" },
      refetch: vi.fn(),
    });

    expect(screen.getByText("Something went wrong loading your organizations.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retrying..." })).toBeDisabled();
    expect(screen.queryByTestId("create-org-prompt")).not.toBeInTheDocument();
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
  });

  it("holds the error state through a retry when organizations were loaded before", () => {
    renderWithProviders(
      {
        data: [{ id: "org-1", name: "Test Org", org_role: "owner" as const, is_demo: false }],
        isLoading: false,
        isFetching: true,
        isError: false,
        error: { status: 500, data: "Internal Server Error" },
        refetch: vi.fn(),
      },
      { activeOrgId: "org-1" },
    );

    expect(screen.getByText("Something went wrong loading your organizations.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retrying..." })).toBeDisabled();
    expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
  });

  describe("sending people to the first-time tax questions", () => {
    function renderAs(role: OrgRole, onboardingCompleted: boolean) {
      vi.mocked(useGetTaxProfileQuery).mockImplementation(((_arg: unknown, options?: { skip?: boolean }) => ({
        data: options?.skip
          ? undefined
          : { id: "p1", organization_id: "org-1", tax_situations: [], dependents_count: 0, onboarding_completed: onboardingCompleted },
        isLoading: false,
      })) as unknown as typeof useGetTaxProfileQuery);
      renderWithProviders(
        { data: [{ id: "org-1", name: "Test Org", org_role: role, is_demo: false }], isLoading: false, isError: false, error: undefined, refetch: vi.fn() },
        { activeOrgId: "org-1" },
      );
    }

    it.each<OrgRole>(["owner", "admin"])("sends a %s of an unanswered workspace there", (role) => {
      renderAs(role, false);
      expect(screen.getByTestId("onboarding-page")).toBeInTheDocument();
    });

    it.each<OrgRole>(["user", "viewer"])("lets a %s in, since only an owner or admin can answer them", (role) => {
      renderAs(role, false);
      expect(screen.getByTestId("protected-content")).toBeInTheDocument();
      expect(vi.mocked(useGetTaxProfileQuery)).toHaveBeenLastCalledWith(undefined, { skip: true });
    });

    it("lets an owner in once they're answered", () => {
      renderAs("owner", true);
      expect(screen.getByTestId("protected-content")).toBeInTheDocument();
    });

    function renderWhileProfile(role: OrgRole, profile: { data?: unknown; error?: unknown }) {
      vi.mocked(useGetTaxProfileQuery).mockReturnValue({ ...profile, isLoading: profile.data === undefined && profile.error === undefined } as unknown as ReturnType<typeof useGetTaxProfileQuery>);
      renderWithProviders(
        { data: [{ id: "org-1", name: "Test Org", org_role: role, is_demo: false }], isLoading: false, isError: false, error: undefined, refetch: vi.fn() },
        { activeOrgId: "org-1" },
      );
    }

    it.each<OrgRole>(["owner", "admin"])("shows a %s the skeleton, not the pages, while the profile loads", (role) => {
      renderWhileProfile(role, {});
      expect(screen.getByRole("status")).toHaveTextContent("Loading your workspace…");
      expect(screen.queryByTestId("protected-content")).not.toBeInTheDocument();
      expect(screen.queryByTestId("onboarding-page")).not.toBeInTheDocument();
    });

    it.each<OrgRole>(["user", "viewer"])("doesn't hold a %s up, since they're never asked", (role) => {
      renderWhileProfile(role, {});
      expect(screen.getByTestId("protected-content")).toBeInTheDocument();
    });

    it("lets an owner in when the profile can't be read", () => {
      renderWhileProfile("owner", { error: { status: 500 } });
      expect(screen.getByTestId("protected-content")).toBeInTheDocument();
    });
  });
});
