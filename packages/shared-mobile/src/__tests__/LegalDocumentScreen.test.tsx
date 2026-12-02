import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { aside, list, paragraph, subheading } from "@platform/core/utils/legal/legalBlocks";
import { bold, code, documentLink, externalLink, pageLink } from "@platform/core/utils/legal/legalInline";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import LegalDocumentScreen from "../components/LegalDocumentScreen";
import ToastProvider from "../components/ToastProvider";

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

async function renderDocument(onOpenDocument = jest.fn()) {
  await render(
    <ToastProvider bottomOffset={0}>
      <LegalDocumentScreen document={DOCUMENT} onOpenDocument={onOpenDocument} />
    </ToastProvider>,
  );
  return onOpenDocument;
}

describe("LegalDocumentScreen", () => {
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
    expect(onOpenDocument).toHaveBeenCalledWith("terms");
  });

  it("shows a page that exists only on the website as plain text, never a link", async () => {
    await renderDocument();
    expect(screen.getByText(/the sign-up page\./)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "sign-up page" })).toBeNull();
  });
});
