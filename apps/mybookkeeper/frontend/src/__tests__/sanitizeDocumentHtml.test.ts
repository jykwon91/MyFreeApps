import * as mammoth from "mammoth";
import { describe, expect, it } from "vitest";
import { sanitizeDocumentHtml } from "@/shared/lib/sanitize-document-html";
import {
  BOLD_TEXT,
  SCRIPT_LINK_TEXT,
  WEB_LINK_URL,
  buildCraftedDocx,
} from "../../e2e/fixtures/crafted-docx";

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(sanitizeDocumentHtml(html), "text/html").body;
}

describe("sanitizeDocumentHtml", () => {
  it("cleans what mammoth emits for a crafted DOCX and keeps the rest", async () => {
    const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(await buildCraftedDocx()) });
    // mammoth passes a link target through as written, so the sanitiser has to catch it.
    expect(value).toContain('href="javascript:void(0)"');

    const body = parse(value);

    expect(body.innerHTML).not.toContain("javascript:");
    expect(body.textContent).toContain(SCRIPT_LINK_TEXT);
    expect(body.querySelector("strong")?.textContent).toBe(BOLD_TEXT);
    expect(body.querySelector(`a[href="${WEB_LINK_URL}"]`)).not.toBeNull();
    expect(body.querySelector("img")?.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
  });

  it("removes event handlers, scripts, styling and forms", () => {
    const body = parse(
      '<p onclick="go()" class="fixed" style="position:fixed">Text</p>' +
        '<img src="x" onerror="go()"><script>go()</script><style>p{}</style>' +
        '<form action="/x"><button>Send</button></form><svg onload="go()"></svg>',
    );

    expect(body.querySelectorAll("script, style, form, svg")).toHaveLength(0);
    for (const element of body.querySelectorAll("*")) {
      for (const { name } of element.attributes) {
        expect(name).not.toMatch(/^on|^class$|^style$/);
      }
    }
    expect(body.querySelector("p")?.textContent).toBe("Text");
  });

  it("keeps tables, lists, headings and footnote anchors", () => {
    const html =
      '<h1>Title</h1><ul><li><em>One</em></li></ul><table><tbody><tr><td colspan="2">Cell</td></tr></tbody></table>' +
      '<p><sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup></p>';

    expect(sanitizeDocumentHtml(html)).toBe(html);
  });

  it("opens web links in a new tab and leaves anchors in place", () => {
    const body = parse('<a href="https://example.com/a">Web</a><a href="#footnote-1">[1]</a>');
    const [web, anchor] = body.querySelectorAll("a");

    expect(web.getAttribute("target")).toBe("_blank");
    expect(web.getAttribute("rel")).toBe("noopener noreferrer");
    expect(anchor.hasAttribute("target")).toBe(false);
  });

  it("removes form controls but keeps checkboxes", () => {
    const body = parse(
      '<input type="password"><input><button>Go</button><select></select><textarea></textarea>' +
        '<input type="checkbox">',
    );

    expect(body.querySelectorAll("button, select, textarea")).toHaveLength(0);
    expect([...body.querySelectorAll("input")].map((input) => input.type)).toEqual(["checkbox"]);
  });
});
