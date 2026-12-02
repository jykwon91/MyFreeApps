import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import { TERMS_OF_SERVICE } from "@mybookkeeper/api-client/constants/legal/termsOfService";
import { spacing, ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView } from "react-native";
import PrivacyRoute from "../app/(app)/privacy";
import SupportRoute from "../app/(app)/support-myfreeapps";
import TermsRoute from "../app/(app)/terms";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
let mockScreenOptions: Record<string, unknown> = {};
let mockUnderneath: string | undefined = "(tabs)";
jest.mock("expo-router", () => ({
  router: { push: (href: unknown) => mockPush(href) },
  Stack: {
    Screen: ({ options }: { options: Record<string, unknown> }) => {
      mockScreenOptions = options;
      return null;
    },
  },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    getState: () => ({ index: 1, routes: [{ name: mockUnderneath }, { name: "terms" }] }),
  }),
}));

// The document's padding, which the scroll leaves above the section heading.
const LAYOUT_PADDING = spacing.lg;

function wrapped(screenElement: React.ReactElement) {
  return <ToastProvider bottomOffset={0}>{screenElement}</ToastProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockScreenOptions = {};
  mockUnderneath = "(tabs)";
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ configured: false }) }) as unknown as typeof fetch;
});

describe("the legal and support screens", () => {
  it("shows the privacy policy's text in the app, and opens the Terms from its link", async () => {
    await render(wrapped(<PrivacyRoute />));
    expect(screen.getByRole("header", { name: PRIVACY_POLICY.title })).toBeTruthy();
    expect(screen.getByText(`Last updated: ${PRIVACY_POLICY.lastUpdated}`)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Who we share your data with" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/terms", params: { section: "text-messages", request: expect.any(String) } });
  });

  it("shows the terms' text in the app, and opens the Privacy Policy from its link", async () => {
    await render(wrapped(<TermsRoute />));
    expect(screen.getByRole("header", { name: TERMS_OF_SERVICE.title })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Limitation of liability" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(mockPush).toHaveBeenCalledWith("/privacy");
  });

  it("opens at the section the link named", async () => {
    mockParams = { section: "text-messages" };
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
    await render(wrapped(<TermsRoute />));
    await fireEvent(screen.getByRole("header", { name: "Text messages" }).parent!, "layout", { nativeEvent: { layout: { x: 0, y: 900, width: 300, height: 200 } } });
    expect(scrollTo).toHaveBeenCalledWith({ y: 900 - LAYOUT_PADDING, animated: false });
    scrollTo.mockRestore();
  });

  it("names More on the back button when the tabs are underneath", async () => {
    await render(wrapped(<TermsRoute />));
    expect(mockScreenOptions).toMatchObject({ title: TERMS_OF_SERVICE.title, headerBackTitle: "More" });
  });

  it("leaves the back title to the screen underneath, like the AI-permission panel or the other document", async () => {
    mockUnderneath = "ai-permission";
    await render(wrapped(<PrivacyRoute />));
    expect(mockScreenOptions.headerBackTitle).toBeUndefined();
  });

  it("never offers the website's text sign-up page as a link", async () => {
    await render(wrapped(<TermsRoute />));
    expect(screen.queryByRole("link", { name: "text sign-up page" })).toBeNull();
  });

  it("shows the Support page in the app, with its title and a back button naming More", async () => {
    await render(wrapped(<SupportRoute />));
    expect(mockScreenOptions).toMatchObject({ title: "Support MyFreeApps", headerBackTitle: "More" });
    expect(screen.getByRole("header", { name: "Please support MyFreeApps!" })).toBeTruthy();
  });
});
