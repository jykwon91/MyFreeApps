import { ToastProvider } from "@platform/mobile";
import { render, screen } from "@testing-library/react-native";
import SupportRoute from "../app/(app)/support-myfreeapps";
import { MORE_MENU } from "../src/constants/moreMenu";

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
  it("is a screen in the app on More, not a page of the website", () => {
    const item = MORE_MENU.flatMap((group) => group.items).find((entry) => entry.label === "Support MyFreeApps");
    expect(item).toEqual({ label: "Support MyFreeApps", screen: "/support-myfreeapps" });
  });

  it("shows the Support page, without the running-costs figures this app can't read", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ configured: false }) }) as unknown as typeof fetch;
    await render(
      <ToastProvider bottomOffset={0}>
        <SupportRoute />
      </ToastProvider>,
    );
    expect(screen.getByRole("header", { name: "Please support MyFreeApps!" })).toBeTruthy();
    expect(mockScreenOptions).toMatchObject({ title: "Support MyFreeApps", headerBackTitle: "More" });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
