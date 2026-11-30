import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { OrgRole } from "@mybookkeeper/api-client/types/organization/OrgRole";
import RequireOnboardingNeeded from "@/shared/components/RequireOnboardingNeeded";

vi.mock("@mybookkeeper/api-client/store/organizationsApi", () => ({ useListOrganizationsQuery: vi.fn() }));
vi.mock("@mybookkeeper/api-client/store/taxProfileApi", () => ({ useGetTaxProfileQuery: vi.fn() }));
vi.mock("@/shared/hooks/useCurrentOrg", () => ({ useActiveOrgId: vi.fn() }));

import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { useGetTaxProfileQuery } from "@mybookkeeper/api-client/store/taxProfileApi";
import { useActiveOrgId } from "@/shared/hooks/useCurrentOrg";

const profile = (onboardingCompleted: boolean) => ({
  id: "p1",
  organization_id: "org-1",
  tax_situations: [],
  dependents_count: 0,
  onboarding_completed: onboardingCompleted,
});

interface Setup {
  role?: OrgRole;
  organizations?: "loading" | "failed";
  profile?: { data?: unknown; error?: unknown };
  activeOrgId?: string | null;
}

function open({ role = "owner", organizations, profile: profileState = { data: profile(false) }, activeOrgId = "org-1" }: Setup = {}) {
  vi.mocked(useActiveOrgId).mockReturnValue(activeOrgId);
  vi.mocked(useListOrganizationsQuery).mockReturnValue(
    (organizations === "loading"
      ? { data: undefined, error: undefined }
      : organizations === "failed"
        ? { data: undefined, error: { status: 500 } }
        : { data: [{ id: "org-1", name: "Mine", org_role: role, is_demo: false, created_at: "2024-01-01T00:00:00Z" }], error: undefined }) as unknown as ReturnType<typeof useListOrganizationsQuery>,
  );
  vi.mocked(useGetTaxProfileQuery).mockImplementation(((_arg: unknown, options?: { skip?: boolean }) =>
    options?.skip ? { data: undefined, error: undefined } : profileState) as unknown as typeof useGetTaxProfileQuery);
  return render(
    <MemoryRouter initialEntries={["/onboarding"]}>
      <Routes>
        <Route path="/" element={<div data-testid="app">The app</div>} />
        <Route path="/onboarding" element={<RequireOnboardingNeeded><div data-testid="questions">Questions</div></RequireOnboardingNeeded>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("who may open /onboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each<OrgRole>(["owner", "admin"])("an %s of an unanswered workspace gets the questions", (role) => {
    open({ role });
    expect(screen.getByTestId("questions")).toBeInTheDocument();
  });

  it("an owner of an answered workspace goes to the app, so the answers aren't overwritten", () => {
    open({ profile: { data: profile(true) } });
    expect(screen.getByTestId("app")).toBeInTheDocument();
  });

  it.each<OrgRole>(["user", "viewer"])("a %s goes to the app, since the server won't take their answers", (role) => {
    open({ role });
    expect(screen.getByTestId("app")).toBeInTheDocument();
    expect(vi.mocked(useGetTaxProfileQuery)).toHaveBeenLastCalledWith(undefined, { skip: true });
  });

  it("shows the skeleton while the workspaces load", () => {
    open({ organizations: "loading" });
    expect(screen.getByTestId("onboarding-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("questions")).not.toBeInTheDocument();
  });

  it("shows the skeleton while an owner's profile loads", () => {
    open({ profile: {} });
    expect(screen.getByTestId("onboarding-skeleton")).toBeInTheDocument();
  });

  it.each([
    ["the workspaces can't load", { organizations: "failed" as const }],
    ["the profile can't load", { profile: { error: { status: 500 } } }],
    ["no workspace is picked yet", { activeOrgId: null }],
  ])("goes to the app, which handles it, when %s", (_case, setup) => {
    open(setup);
    expect(screen.getByTestId("app")).toBeInTheDocument();
  });
});
