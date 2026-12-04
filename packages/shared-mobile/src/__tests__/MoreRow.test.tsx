import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, StyleSheet, Text } from "react-native";
import MoreRow from "../components/MoreRow";
import { lightColors } from "../theme/colors";
import type { MoreRowProps } from "../types/MoreRowProps";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

async function renderRow(props: MoreRowProps) {
  await render(<MoreRow {...props} />);
}

// What the responder system hands a Pressable, enough for it to start and end a press.
const TOUCH = { nativeEvent: {}, currentTarget: { measure: () => undefined }, persist: () => undefined };

describe("MoreRow", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("opens the app's own screen and never the browser", async () => {
    const open = jest.spyOn(Linking, "openURL");
    await renderRow({ item: { label: "Vendors", screen: "/vendors" } });
    const row = screen.getByRole("button", { name: "Vendors" });
    expect(row.props.accessibilityHint).toBeUndefined();
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith("/vendors");
    expect(open).not.toHaveBeenCalled();
  });

  it("runs its own action and reads out the line under the label", async () => {
    const onPress = jest.fn();
    await renderRow({ item: { label: "Account", screen: "/more" }, onPress, secondary: "Settings" });
    await fireEvent.press(screen.getByRole("button", { name: "Account, Settings" }));
    expect(onPress).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalledWith("/more");
  });

  it("shades the row while a finger is on it", async () => {
    await renderRow({ item: { label: "Vendors", screen: "/vendors" } });
    const background = () => StyleSheet.flatten(screen.getByRole("button", { name: "Vendors" }).props.style).backgroundColor;
    expect(background()).toBeUndefined();
    await fireEvent(screen.getByRole("button", { name: "Vendors" }), "responderGrant", TOUCH);
    expect(background()).toBe(lightColors.muted);
  });

  it("shows the item's description under its label", async () => {
    await renderRow({ item: { label: "topdeadcenter", screen: "/x", description: "The guild" } });
    expect(screen.getByRole("button", { name: "topdeadcenter, The guild" })).toBeTruthy();
    expect(screen.getByText("The guild")).toBeTruthy();
  });
});

describe("MoreRow with a picture", () => {
  it("shows it beside the label and holds the line under the label to two lines", async () => {
    await renderRow({ item: { label: "Server status", screen: "/x", description: "Is the realm up?" }, icon: <Text>pic</Text> });
    expect(screen.getByRole("button", { name: "Server status, Is the realm up?" })).toBeTruthy();
    expect(screen.getByText("pic", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("Is the realm up?").props.numberOfLines).toBe(2);
  });

  it("shows a placeholder instead of the line while it loads, and reads out the label alone", async () => {
    await renderRow({ item: { label: "Server status", screen: "/x", description: "Is the realm up?" }, linePlaceholder: <Text>loading</Text> });
    expect(screen.getByRole("button", { name: "Server status" })).toBeTruthy();
    expect(screen.getByText("loading")).toBeTruthy();
    expect(screen.queryByText("Is the realm up?")).toBeNull();
  });
});
