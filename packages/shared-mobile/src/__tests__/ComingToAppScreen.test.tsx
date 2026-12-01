import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import ComingToAppScreen from "../components/ComingToAppScreen";
import ToastProvider from "../components/ToastProvider";

async function renderScreen(extra: { heading?: string; body?: string } = {}) {
  await render(
    <ToastProvider bottomOffset={0}>
      <ComingToAppScreen title="Applications" webBaseUrl="https://web.test" webPath="/applications" {...extra} />
    </ToastProvider>,
  );
}

describe("ComingToAppScreen", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("names the screen and opens its page on the website", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderScreen();
    expect(screen.getByRole("header", { name: "Applications" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Open on the website" }));
    expect(open).toHaveBeenCalledWith("https://web.test/applications");
  });

  it("says what the screen will have under a heading of its own", async () => {
    await renderScreen({ heading: "Your applications", body: "Track every application." });
    expect(screen.getByRole("header", { name: "Your applications" })).toBeTruthy();
    expect(screen.getByText("Track every application.")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Applications" })).toBeNull();
  });

  it("says so when the phone can't open the website", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no browser"));
    await renderScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Open on the website" }));
    expect(await screen.findByText("I couldn't open that on this phone.")).toBeTruthy();
  });
});
