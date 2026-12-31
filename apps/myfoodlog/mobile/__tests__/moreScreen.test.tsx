import { SessionProvider, type MobileSession } from "@platform/mobile";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import MoreScreen from "../src/features/more/MoreScreen";
import { renderScreen, resetScreenStore } from "./support/renderScreen";
import { TEST_IDS } from "../src/constants/testIds";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

// useSyncExternalStore needs the same state object back until it changes.
const SIGNED_IN = { status: "signedIn", email: "a@example.com", sessionId: "s" };
const signOut = jest.fn(async () => ({ serverReached: true }));
const SESSION = { start: async () => {}, signOut, getState: () => SIGNED_IN, subscribe: () => () => {} } as unknown as MobileSession;

function pressInAlert(label: string): void {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as AlertButton[];
  buttons.find((button) => button.text === label)?.onPress?.();
}

async function showMore(): Promise<void> {
  await renderScreen(
    <SessionProvider session={SESSION}>
      <MoreScreen />
    </SessionProvider>,
  );
}

beforeEach(() => {
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("MoreScreen", () => {
  it("shows who is signed in, with Export my data and Delete account in the app", async () => {
    await showMore();
    expect(screen.getByText("Signed in as a@example.com")).toBeTruthy();
    expect(screen.getByTestId(TEST_IDS.exportData)).toBeTruthy();
    const row = screen.getByTestId(TEST_IDS.deleteAccount);
    expect(row.props.accessibilityHint).toBe("Opens a screen to permanently delete your account");
    await fireEvent.press(row);
    expect(mockPush).toHaveBeenCalledWith("/delete-account");
  });

  it("asks before signing out, and stays signed in on Cancel", async () => {
    await showMore();
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    expect(Alert.alert).toHaveBeenCalledWith("Sign out of MyFoodLog?", expect.any(String), expect.any(Array), expect.anything());
    await act(async () => pressInAlert("Cancel"));
    expect(signOut).not.toHaveBeenCalled();
  });

  it("signs out once confirmed", async () => {
    await showMore();
    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));
    await act(async () => pressInAlert("Sign out"));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });
});
