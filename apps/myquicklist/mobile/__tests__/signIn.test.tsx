import { createMobileSession, SessionProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import SignInRoute from "../app/sign-in";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

// Sign-up and password reset are screens of the app; a phone app never sends them to its own website.
describe("sign-in", () => {
  it("opens the app's own sign-up and forgot-password screens, never the website", async () => {
    const openURL = jest.spyOn(Linking, "openURL");
    await render(
      <SessionProvider session={createMobileSession()}>
        <SignInRoute />
      </SessionProvider>,
    );

    await fireEvent.press(screen.getByRole("link", { name: "New here? Create an account" }));
    expect(mockPush).toHaveBeenLastCalledWith("/register");
    await fireEvent.press(screen.getByRole("link", { name: "Forgot your password?" }));
    expect(mockPush).toHaveBeenLastCalledWith("/forgot-password");
    expect(openURL).not.toHaveBeenCalled();
  });
});
