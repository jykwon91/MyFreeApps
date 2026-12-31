import DOMPurify from "dompurify";

// Its own instance: a hook on the shared default export would also run for posthog-js.
const purifier = DOMPurify(window);

purifier.addHook("afterSanitizeAttributes", (element) => {
  // Web links open beside the app; `#` footnote anchors stay in the preview.
  if (element.tagName === "A" && /^https?:/i.test(element.getAttribute("href") ?? "")) {
    element.setAttribute("target", "_blank");
    element.setAttribute("rel", "noopener noreferrer");
  }
  // mammoth emits checkboxes for Word checkboxes; no other field belongs in a preview.
  if (element.tagName === "INPUT" && element.getAttribute("type") !== "checkbox") {
    element.remove();
  }
});

/**
 * Cleans HTML converted from an uploaded document before it is put in the page.
 *
 * Keeps ordinary formatting, tables, links and `data:` images (how mammoth embeds
 * pictures); the page's `img-src` policy is what stops remote images loading. `class` and `style` go too, since a document's own style map can name
 * them and the app's stylesheet would apply them.
 */
export function sanitizeDocumentHtml(html: string): string {
  return purifier.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "button", "select", "textarea"],
    FORBID_ATTR: ["style", "class"],
  });
}
