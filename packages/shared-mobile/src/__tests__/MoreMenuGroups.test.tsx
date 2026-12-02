import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking } from "react-native";
import MoreMenuGroups from "../components/MoreMenuGroups";
import { lightColors } from "../theme/colors";
import type { MoreMenuGroup } from "../types/MoreMenuGroup";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const GROUPS: readonly MoreMenuGroup[] = [
  { title: "Work", items: [{ label: "Companies", screen: "/companies" }] },
  { title: "Account", items: [{ label: "Security", screen: "/security" }, { label: "Support MyFreeApps", screen: "/support-myfreeapps" }] },
];

async function renderGroups() {
  await render(<MoreMenuGroups groups={GROUPS} />);
}

describe("MoreMenuGroups", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("heads each group with its title, in order, in the muted heading style", async () => {
    await renderGroups();
    const headings = screen.getAllByRole("header");
    expect(headings.map((heading) => heading.props.children)).toEqual(["Work", "Account"]);
    expect(headings[0]).toHaveStyle({ color: lightColors.mutedForeground, fontWeight: "700" });
  });

  it("puts a group's larger heading above its title", async () => {
    await render(<MoreMenuGroups groups={[{ heading: "WoW Forever", title: "You", items: [{ label: "Legacy", screen: "/legacy" }] }]} />);
    expect(screen.getAllByRole("header").map((heading) => heading.props.children)).toEqual(["WoW Forever", "You"]);
  });

  it("lists each group's places under it", async () => {
    await renderGroups();
    expect(screen.getAllByRole("button").map((button) => button.props.accessibilityLabel)).toEqual([
      "Companies",
      "Security",
      "Support MyFreeApps",
    ]);
  });

  it("opens the app's own screen for every place, never the browser", async () => {
    const open = jest.spyOn(Linking, "openURL");
    await renderGroups();
    await fireEvent.press(screen.getByRole("button", { name: "Companies" }));
    expect(router.push).toHaveBeenCalledWith("/companies");
    await fireEvent.press(screen.getByRole("button", { name: "Security" }));
    expect(router.push).toHaveBeenCalledWith("/security");
    expect(open).not.toHaveBeenCalled();
  });
});
