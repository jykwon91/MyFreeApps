import { describe, expect, it } from "vitest";
import { aside, list, paragraph, subheading } from "../utils/legal/legalBlocks";
import { bold, code, documentLink, externalLink, pageLink } from "../utils/legal/legalInline";
import { youtubeWatchUrl } from "../utils/support/youtubeWatchUrl";

describe("legal inline runs", () => {
  it("builds each kind of link with its target", () => {
    expect(externalLink("a", "https://x.test")).toEqual({ text: "a", link: { kind: "external", url: "https://x.test" } });
    expect(documentLink("b", "terms", "sms")).toEqual({ text: "b", link: { kind: "document", documentId: "terms", anchor: "sms" } });
    expect(pageLink("c", "/sms-signup")).toEqual({ text: "c", link: { kind: "page", path: "/sms-signup" } });
  });

  it("builds bold and code runs", () => {
    expect(bold("x")).toEqual({ bold: "x" });
    expect(code("y")).toEqual({ code: "y" });
  });
});

describe("legal blocks", () => {
  it("builds paragraphs, asides, lists and subheadings", () => {
    expect(paragraph("a", bold("b"))).toEqual({ type: "paragraph", content: ["a", { bold: "b" }] });
    expect(aside("n")).toEqual({ type: "paragraph", content: ["n"], tone: "aside" });
    expect(list(["one"], ["two"])).toEqual({ type: "list", items: [["one"], ["two"]] });
    expect(subheading("h")).toEqual({ type: "subheading", text: "h" });
  });
});

describe("youtubeWatchUrl", () => {
  it("points at the video's page on YouTube", () => {
    expect(youtubeWatchUrl("abc123")).toBe("https://www.youtube.com/watch?v=abc123");
  });

  it("encodes an id that isn't plain", () => {
    expect(youtubeWatchUrl("a&b")).toBe("https://www.youtube.com/watch?v=a%26b");
  });
});
