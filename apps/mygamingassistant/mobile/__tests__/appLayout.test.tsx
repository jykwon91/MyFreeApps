import { useToast } from "@platform/mobile";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { renderRouter } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";
import AppLayout from "../app/(app)/_layout";
import "../src/lib/store";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

function Sender() {
  const { showToast } = useToast();
  return (
    <Pressable onPress={() => showToast("Saved.")}>
      <Text>Send</Text>
    </Pressable>
  );
}

describe("the app layout", () => {
  it("lets every screen in it show a toast", async () => {
    await renderRouter({ "(app)/_layout": AppLayout, "(app)/index": Sender }, { initialUrl: "/" });
    await fireEvent.press(screen.getByText("Send"));
    expect(screen.getByRole("alert", { name: "Saved." })).toBeTruthy();
  });

  it("lets the shared WoW code's messages show as toasts, and takes the bridge down with the layout", async () => {
    const { unmount } = await renderRouter({ "(app)/_layout": AppLayout, "(app)/index": Sender }, { initialUrl: "/" });
    await act(async () => getWowPlatform().toast.error("Blizzard didn't answer."));
    expect(screen.getByRole("alert", { name: "Blizzard didn't answer." })).toBeTruthy();
    await unmount();
    expect(() => getWowPlatform().toast.error("again")).toThrow("no bridge");
  });
});
