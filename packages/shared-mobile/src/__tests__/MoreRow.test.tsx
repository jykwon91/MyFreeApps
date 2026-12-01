import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, StyleSheet } from "react-native";
import MoreRow from "../components/MoreRow";
import { EXTERNAL_LINK_GLYPH } from "../constants/links";
import { lightColors } from "../theme/colors";
import ToastProvider from "../components/ToastProvider";
import type { MoreRowProps } from "../types/MoreRowProps";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

async function renderRow(props: Omit<MoreRowProps, "webBaseUrl">) {
  await render(
    <ToastProvider bottomOffset={0}>
      <MoreRow webBaseUrl="https://web.test" {...props} />
    </ToastProvider>,
  );
}

// What the responder system hands a Pressable, enough for it to start and end a press.
const TOUCH = { nativeEvent: {}, currentTarget: { measure: () => undefined }, persist: () => undefined };

describe("MoreRow", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("opens the website page of something the app hasn't built", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderRow({ item: { label: "Documents", webPath: "/documents" } });
    const row = screen.getByRole("link", { name: "Documents" });
    expect(row.props.accessibilityHint).toBe("Opens your browser");
    await fireEvent.press(row);
    expect(open).toHaveBeenCalledWith("https://web.test/documents");
  });

  it("opens the app's own screen when it has one", async () => {
    const open = jest.spyOn(Linking, "openURL");
    await renderRow({ item: { label: "Vendors", webPath: "/vendors", screen: "/vendors" } });
    await fireEvent.press(screen.getByRole("button", { name: "Vendors" }));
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

  it("says so when the phone can't open the website", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no browser"));
    await renderRow({ item: { label: "Documents", webPath: "/documents" } });
    await fireEvent.press(screen.getByRole("link", { name: "Documents" }));
    expect(await screen.findByText("I couldn't open that on this phone.")).toBeTruthy();
  });

  it("opens again after a failed open", async () => {
    const open = jest.spyOn(Linking, "openURL").mockRejectedValueOnce(new Error("no browser")).mockResolvedValueOnce(undefined);
    await renderRow({ item: { label: "Documents", webPath: "/documents" } });
    const row = screen.getByRole("link", { name: "Documents" });
    await fireEvent.press(row);
    await screen.findByText("I couldn't open that on this phone.");
    await fireEvent.press(row);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("shades the row while a finger is on it", async () => {
    await renderRow({ item: { label: "Documents", webPath: "/documents" } });
    const background = () => StyleSheet.flatten(screen.getByRole("link", { name: "Documents" }).props.style).backgroundColor;
    expect(background()).toBeUndefined();
    await fireEvent(screen.getByRole("link", { name: "Documents" }), "responderGrant", TOUCH);
    expect(background()).toBe(lightColors.muted);
  });

  it("opens the website once for repeat taps, and again after it has opened", async () => {
    let finish: () => void = () => undefined;
    const open = jest.spyOn(Linking, "openURL").mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    await renderRow({ item: { label: "Documents", webPath: "/documents" } });
    const row = screen.getByRole("link", { name: "Documents" });
    await fireEvent.press(row);
    await fireEvent.press(row);
    expect(open).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    await fireEvent.press(row);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("marks only the rows that leave the app with an external-link glyph", async () => {
    await render(
      <ToastProvider bottomOffset={0}>
        <MoreRow item={{ label: "Documents", webPath: "/documents" }} webBaseUrl="https://web.test" />
        <MoreRow item={{ label: "Vendors", webPath: "/vendors", screen: "/vendors" }} webBaseUrl="https://web.test" />
        <MoreRow item={{ label: "Account", screen: "/more" }} webBaseUrl="https://web.test" />
      </ToastProvider>,
    );
    expect(within(screen.getByRole("link", { name: "Documents" })).getByText(EXTERNAL_LINK_GLYPH, { includeHiddenElements: true })).toBeTruthy();
    expect(within(screen.getByRole("button", { name: "Vendors" })).queryByText(EXTERNAL_LINK_GLYPH, { includeHiddenElements: true })).toBeNull();
    expect(within(screen.getByRole("button", { name: "Account" })).queryByText(EXTERNAL_LINK_GLYPH, { includeHiddenElements: true })).toBeNull();
  });

  it("shows the item's description under its label", async () => {
    await renderRow({ item: { label: "topdeadcenter", webPath: "/x", description: "The guild" } });
    expect(screen.getByRole("link", { name: "topdeadcenter, The guild" })).toBeTruthy();
    expect(screen.getByText("The guild")).toBeTruthy();
  });
});
