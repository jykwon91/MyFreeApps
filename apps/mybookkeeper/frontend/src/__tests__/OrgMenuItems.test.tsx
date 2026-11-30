import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import type { OrgWithRole } from "@mybookkeeper/api-client/types/organization/OrgWithRole";
import OrgMenuItems from "@/app/features/organizations/OrgMenuItems";

const ORGS: OrgWithRole[] = [
  { id: "org-1", name: "Mine", org_role: "owner", is_demo: false, created_at: "2024-01-01T00:00:00Z" },
  { id: "org-2", name: "Theirs", org_role: "viewer", is_demo: false, created_at: "2024-01-01T00:00:00Z" },
];

function renderOpenMenu(onSelect: (orgId: string) => void) {
  return render(
    <DropdownMenu.Root open>
      <DropdownMenu.Trigger>Open</DropdownMenu.Trigger>
      <DropdownMenu.Content>
        <OrgMenuItems organizations={ORGS} activeOrgId="org-1" onSelect={onSelect} />
      </DropdownMenu.Content>
    </DropdownMenu.Root>,
  );
}

describe("OrgMenuItems", () => {
  it("lists each workspace with the user's role, as a 44px item", () => {
    renderOpenMenu(vi.fn());
    const items = screen.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["MineOwner", "TheirsViewer"]);
    for (const item of items) expect(item.className).toContain("min-h-[44px]");
  });

  it("marks only the open workspace", () => {
    renderOpenMenu(vi.fn());
    const [mine, theirs] = screen.getAllByRole("menuitem");
    expect(mine.querySelector("svg")).not.toBeNull();
    expect(theirs.querySelector("svg")).toBeNull();
  });

  it("says which was picked", async () => {
    const onSelect = vi.fn();
    renderOpenMenu(onSelect);
    await userEvent.setup().click(screen.getByRole("menuitem", { name: /Theirs/ }));
    expect(onSelect).toHaveBeenCalledWith("org-2");
  });
});
