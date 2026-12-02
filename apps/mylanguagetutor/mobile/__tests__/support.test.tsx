import { ToastProvider } from "@platform/mobile";
import { render, screen } from "@testing-library/react-native";
import SupportRoute from "../app/(app)/support-myfreeapps";
import { SETTINGS_MENU } from "../src/constants/settingsMenu";

let mockScreenOptions: Record<string, unknown> = {};
jest.mock("expo-router", () => ({
  Stack: {
    Screen: ({ options }: { options: Record<string, unknown> }) => {
      mockScreenOptions = options;
      return null;
    },
  },
}));

describe("Support MyFreeApps", () => {
  it("is a screen in the app in Settings, not a page of the website", () => {
    const item = SETTINGS_MENU.flatMap((group) => group.items).find((entry) => entry.label === "Support MyFreeApps");
    expect(item).toEqual({ label: "Support MyFreeApps", screen: "/support-myfreeapps" });
  });

  it("shows the Support page", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ configured: false }) }) as unknown as typeof fetch;
    await render(
      <ToastProvider bottomOffset={0}>
        <SupportRoute />
      </ToastProvider>,
    );
    expect(screen.getByRole("header", { name: "Please support MyFreeApps!" })).toBeTruthy();
    expect(mockScreenOptions).toMatchObject({ title: "Support MyFreeApps", headerBackTitle: "Settings" });
  });
});
