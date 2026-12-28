import { useToast } from "@platform/mobile";
import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { Pressable, Text } from "react-native";
import { Provider } from "react-redux";
import AppLayout from "../app/(app)/_layout";
import { makeStore } from "../src/lib/store";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

function Sender() {
  const { showToast } = useToast();
  return (
    <Pressable onPress={() => showToast("Saved.")}>
      <Text>Send</Text>
    </Pressable>
  );
}

describe("the signed-in layout", () => {
  it("lets every screen in it show a toast", async () => {
    // Under the store, as the root layout puts it: the layout's delete-with-Undo sends through it.
    const store = makeStore();
    function Layout() {
      return (
        <Provider store={store}>
          <AppLayout />
        </Provider>
      );
    }
    await renderRouter({ "(app)/_layout": Layout, "(app)/index": Sender }, { initialUrl: "/" });
    await fireEvent.press(screen.getByText("Send"));
    expect(screen.getByRole("alert", { name: "Saved." })).toBeTruthy();
  });
});
