import DOMPurify from "dompurify";

/**
 * Cleans HTML converted from an uploaded document before it is put in the page.
 *
 * Keeps ordinary formatting, tables, links and `data:` images (how mammoth embeds
 * pictures). `class` and `style` go too, since a document's own style map can name
 * them and the app's stylesheet would apply them.
 */
export function sanitizeDocumentHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form"],
    FORBID_ATTR: ["style", "class"],
  });
}
