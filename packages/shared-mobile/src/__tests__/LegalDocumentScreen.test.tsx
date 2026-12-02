import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { aside, list, paragraph, subheading } from "@platform/core/utils/legal/legalBlocks";
import { bold, code, documentLink, externalLink, pageLink } from "@platform/core/utils/legal/legalInline";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking, ScrollView } from "react-native";
import LegalDocumentScreen from "../components/LegalDocumentScreen";
import ToastProvider from "../components/ToastProvider";
import { spacing } from "../theme/spacing";

const DOCUMENT: LegalDocument = {
  title: "Privacy Policy",
  lastUpdated: "2026-12-01",
  sections: [
    { id: "intro", blocks: [paragraph("Plain intro with no heading.")] },
    {
      id: "sharing",
      heading: "Who we share with",
      blocks: [
        subheading("Anthropic"),
        paragraph("Their ", externalLink("privacy policy", "https://example.com/privacy"), " applies."),
        list(["First item"], [bold("Bold"), " second item"]),
        paragraph("See ", documentLink("Text messages", "terms", "text-messages"), " and the ", pageLink("sign-up page", "/sms-signup"), "."),
        aside("Endpoint: ", code("GET /api/x")),
      ],
    },
  ],
};

// The document's padding, which the scroll leaves above the section heading.
const LAYOUT_PADDING = spacing.lg;

async function renderDocument(onOpenDocument = jest.fn(), scrollToSection?: string, scrollRequest?: string) {
  await render(
    <ToastProvider bottomOffset={0}>
      <LegalDocumentScreen document={DOCUMENT} onOpenDocument={onOpenDocument} scrollToSection={scrollToSection} scrollRequest={scrollRequest} />
    </ToastProvider>,
  );
  return onOpenDocument;
}

describe("LegalDocumentScreen", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("shows the title, date, headings and every block's text", async () => {
    await renderDocument();
    expect(screen.getByRole("header", { name: "Privacy Policy" })).toBeTruthy();
    expect(screen.getByText("Last updated: 2026-12-01")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Who we share with" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Anthropic" })).toBeTruthy();
    expect(screen.getByText("Plain intro with no heading.")).toBeTruthy();
    expect(screen.getByText(/First item/)).toBeTruthy();
    expect(screen.getByText(/second item/)).toBeTruthy();
    expect(screen.getByText(/GET \/api\/x/)).toBeTruthy();
  });

  it("opens an outside site in the browser", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderDocument();
    await fireEvent.press(screen.getByRole("link", { name: "privacy policy" }));
    expect(open).toHaveBeenCalledWith("https://example.com/privacy");
  });

  it("opens the other legal document inside the app", async () => {
    const onOpenDocument = await renderDocument();
    await fireEvent.press(screen.getByRole("link", { name: "Text messages" }));
    expect(onOpenDocument).toHaveBeenCalledWith("terms", "text-messages");
  });

  it("scrolls to the section a link named, once it is laid out", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
    await renderDocument(jest.fn(), "sharing");
    await fireEvent(screen.getByRole("header", { name: "Who we share with" }).parent!, "layout", { nativeEvent: { layout: { x: 0, y: 420, width: 300, height: 200 } } });
    expect(scrollTo).toHaveBeenCalledWith({ y: 420 - LAYOUT_PADDING, animated: false });
    // A later layout, like a text size change, doesn't pull the reader back.
    await fireEvent(screen.getByRole("header", { name: "Who we share with" }).parent!, "layout", { nativeEvent: { layout: { x: 0, y: 460, width: 300, height: 200 } } });
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("scrolls again when the same section is asked for again, and after a visit without one", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
    const layout = { nativeEvent: { layout: { x: 0, y: 420, width: 300, height: 200 } } };
    const view = (section?: string, request?: string) => (
      <ToastProvider bottomOffset={0}>
        <LegalDocumentScreen document={DOCUMENT} onOpenDocument={jest.fn()} scrollToSection={section} scrollRequest={request} />
      </ToastProvider>
    );
    const { rerender } = await render(view("sharing", "1"));
    await fireEvent(screen.getByRole("header", { name: "Who we share with" }).parent!, "layout", layout);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await rerender(view("sharing", "2"));
    expect(scrollTo).toHaveBeenCalledTimes(2);
    await rerender(view(undefined, undefined));
    await rerender(view("sharing", "2"));
    expect(scrollTo).toHaveBeenCalledTimes(3);
  });

  it("stays at the top for a section the document doesn't have", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => undefined);
    await renderDocument(jest.fn(), "nope");
    await fireEvent(screen.getByRole("header", { name: "Who we share with" }).parent!, "layout", { nativeEvent: { layout: { x: 0, y: 420, width: 300, height: 200 } } });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("shows a page that exists only on the website as plain text, never a link", async () => {
    await renderDocument();
    expect(screen.getByText(/the sign-up page\./)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "sign-up page" })).toBeNull();
  });
});
