import { createMobileSession, SessionProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import SignInRoute from "../app/sign-in";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

// Password reset is a screen of the app, never the website; this single-user app offers no sign-up at all.
describe("sign-in", () => {
  it("opens the app's own forgot-password screen, offers no sign-up, and never opens the website", async () => {
    const openURL = jest.spyOn(Linking, "openURL");
    await render(
      <SessionProvider session={createMobileSession()}>
        <SignInRoute />
      </SessionProvider>,
    );

    expect(screen.queryByRole("link", { name: "New here? Create an account" })).toBeNull();
    expect(screen.getByText(/invite-only/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Forgot your password?" }));
    expect(mockPush).toHaveBeenLastCalledWith("/forgot-password");
    expect(openURL).not.toHaveBeenCalled();
  });
});
