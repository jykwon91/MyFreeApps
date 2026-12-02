import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import { TERMS_OF_SERVICE } from "@mybookkeeper/api-client/constants/legal/termsOfService";
import { spacing, ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView } from "react-native";
import PrivacyRoute from "../app/(app)/privacy";
import SupportRoute from "../app/(app)/support-myfreeapps";
import TermsRoute from "../app/(app)/terms";

const mockOpenDocument = jest.fn();
let mockParams: Record<string, string> = {};
let mockScreenOptions: Record<string, unknown> = {};
jest.mock("expo-router", () => ({
  Stack: {
    Screen: ({ options }: { options: Record<string, unknown> }) => {
      mockScreenOptions = options;
      return null;
    },
  },
  useLocalSearchParams: () => mockParams,
}));

const mockBackTitle = jest.fn<string | undefined, []>(() => undefined);
jest.mock("../src/features/legal/useOpenLegalDocument", () => ({ useOpenLegalDocument: () => mockOpenDocument }));
jest.mock("../src/features/legal/useLegalBackTitle", () => ({ useLegalBackTitle: () => mockBackTitle() }));

// The document's padding, which the scroll leaves above the section heading.
const LAYOUT_PADDING = spacing.lg;

function wrapped(screenElement: React.ReactElement) {
  return <ToastProvider bottomOffset={0}>{screenElement}</ToastProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockScreenOptions = {};
  mockBackTitle.mockReturnValue(undefined);
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ configured: false }) }) as unknown as typeof fetch;
});

describe("the legal and support screens", () => {
  it("shows the privacy policy's text in the app, and opens the Terms from its link", async () => {
    await render(wrapped(<PrivacyRoute />));
    expect(screen.getByRole("header", { name: PRIVACY_POLICY.title })).toBeTruthy();
    expect(screen.getByText(`Last updated: ${PRIVACY_POLICY.lastUpdated}`)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Who we share your data with" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    expect(mockOpenDocument).toHaveBeenCalledWith("terms", "text-messages");
  });

  it("shows the terms' text in the app, and opens the Privacy Policy from its link", async () => {
    await render(wrapped(<TermsRoute />));
    expect(screen.getByRole("header", { name: TERMS_OF_SERVICE.title })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Limitation of liability" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(mockOpenDocument).toHaveBeenCalledWith("privacy", undefined);
  });

  it("opens at the section the link named", async () => {
    mockParams = { section: "text-messages" };
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
    await render(wrapped(<TermsRoute />));
    await fireEvent(screen.getByRole("header", { name: "Text messages" }).parent!, "layout", { nativeEvent: { layout: { x: 0, y: 900, width: 300, height: 200 } } });
    expect(scrollTo).toHaveBeenCalledWith({ y: 900 - LAYOUT_PADDING, animated: false });
    scrollTo.mockRestore();
  });

  it("passes the back title on to the screen's header", async () => {
    mockBackTitle.mockReturnValue("More");
    await render(wrapped(<TermsRoute />));
    expect(mockScreenOptions).toMatchObject({ title: TERMS_OF_SERVICE.title, headerBackTitle: "More" });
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
