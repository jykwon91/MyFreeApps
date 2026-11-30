import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { OrgWithRole } from "@mybookkeeper/api-client/types/organization/OrgWithRole";
import OnboardingWayOut from "@/app/features/onboarding/OnboardingWayOut";
import { ONBOARDING_WAY_OUT_TEST_IDS as TEST_IDS } from "@/shared/lib/onboarding-way-out";

const mockDispatch = vi.fn();
const mockNavigate = vi.fn();
const mockLogout = vi.fn();

vi.mock("react-redux", () => ({ useDispatch: () => mockDispatch }));
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => mockNavigate,
}));
vi.mock("@mybookkeeper/api-client/store/organizationsApi", () => ({ useListOrganizationsQuery: vi.fn() }));
vi.mock("@/shared/hooks/useCurrentOrg", () => ({ useActiveOrgId: () => "org-1" }));
vi.mock("@/shared/store/organizationSlice", () => ({
  switchOrg: vi.fn((id: string) => ({ type: "switchOrg", payload: id })),
}));
vi.mock("@/shared/lib/auth", () => ({ logout: () => mockLogout() }));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
}));

import { useListOrganizationsQuery } from "@mybookkeeper/api-client/store/organizationsApi";
import { showSuccess } from "@platform/ui";

function org(id: string, name: string, orgRole: OrgWithRole["org_role"]): OrgWithRole {
  return { id, name, org_role: orgRole, is_demo: false, created_at: "2024-01-01T00:00:00Z" };
}

function withOrganizations(organizations: OrgWithRole[]) {
  vi.mocked(useListOrganizationsQuery).mockReturnValue({ data: organizations } as unknown as ReturnType<typeof useListOrganizationsQuery>);
}

function renderWayOut(disabled = false) {
  return render(<MemoryRouter><OnboardingWayOut disabled={disabled} /></MemoryRouter>);
}

describe("the way out of the tax questions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    withOrganizations([org("org-1", "Mine", "owner")]);
  });

  it("signs out", async () => {
    renderWayOut();
    await userEvent.setup().click(screen.getByTestId(TEST_IDS.signOut));
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it("offers no switch with only the one workspace", () => {
    renderWayOut();
    expect(screen.queryByTestId(TEST_IDS.switchWorkspace)).not.toBeInTheDocument();
  });

  it("switches to another workspace and goes to the app, which decides whether to ask again", async () => {
    withOrganizations([org("org-1", "Mine", "owner"), org("org-2", "Theirs", "viewer")]);
    const user = userEvent.setup();
    renderWayOut();
    await user.click(screen.getByTestId(TEST_IDS.switchWorkspace));
    await user.click(await screen.findByRole("menuitem", { name: /Theirs/ }));

    expect(mockDispatch).toHaveBeenCalledWith({ type: "switchOrg", payload: "org-2" });
    expect(showSuccess).toHaveBeenCalledWith("You're now in Theirs.");
    expect(mockNavigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("does nothing when the open workspace is picked", async () => {
    withOrganizations([org("org-1", "Mine", "owner"), org("org-2", "Theirs", "viewer")]);
    const user = userEvent.setup();
    renderWayOut();
    await user.click(screen.getByTestId(TEST_IDS.switchWorkspace));
    await user.click(await screen.findByRole("menuitem", { name: /Mine/ }));

    expect(mockDispatch).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("can't be used while the answers save", () => {
    withOrganizations([org("org-1", "Mine", "owner"), org("org-2", "Theirs", "viewer")]);
    renderWayOut(true);
    expect(screen.getByTestId(TEST_IDS.signOut)).toBeDisabled();
    expect(screen.getByTestId(TEST_IDS.switchWorkspace)).toBeDisabled();
  });
});
