import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import { TERMS_OF_SERVICE } from "@mybookkeeper/api-client/constants/legal/termsOfService";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView } from "react-native";
import PrivacyRoute from "../app/(app)/privacy";
import SupportRoute from "../app/(app)/support-myfreeapps";
import TermsRoute from "../app/(app)/terms";

const LAYOUT_PADDING = 16;
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (href: unknown) => mockPush(href) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
}));

function wrapped(screenElement: React.ReactElement) {
  return <ToastProvider bottomOffset={0}>{screenElement}</ToastProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ configured: false }) }) as unknown as typeof fetch;
});

describe("the legal and support screens", () => {
  it("shows the privacy policy's text in the app, and opens the Terms from its link", async () => {
    await render(wrapped(<PrivacyRoute />));
    expect(screen.getByRole("header", { name: PRIVACY_POLICY.title })).toBeTruthy();
    expect(screen.getByText(`Last updated: ${PRIVACY_POLICY.lastUpdated}`)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Who we share your data with" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/terms", params: { from: "privacy", section: "text-messages", request: expect.any(String) } });
  });

  it("shows the terms' text in the app, and opens the Privacy Policy from its link", async () => {
    await render(wrapped(<TermsRoute />));
    expect(screen.getByRole("header", { name: TERMS_OF_SERVICE.title })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Limitation of liability" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/privacy", params: { from: "terms" } });
  });

  it("opens at the section the link named", async () => {
    mockParams = { section: "text-messages" };
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
    await render(wrapped(<TermsRoute />));
    await fireEvent(screen.getByRole("header", { name: "Text messages" }).parent!, "layout", { nativeEvent: { layout: { x: 0, y: 900, width: 300, height: 200 } } });
    expect(scrollTo).toHaveBeenCalledWith({ y: 900 - LAYOUT_PADDING, animated: false });
    scrollTo.mockRestore();
  });

  it("never offers the website's text sign-up page as a link", async () => {
    await render(wrapped(<TermsRoute />));
    expect(screen.queryByRole("link", { name: "text sign-up page" })).toBeNull();
  });

  it("shows the Support page in the app", async () => {
    await render(wrapped(<SupportRoute />));
    expect(screen.getByRole("header", { name: "Please support MyFreeApps!" })).toBeTruthy();
  });
});
