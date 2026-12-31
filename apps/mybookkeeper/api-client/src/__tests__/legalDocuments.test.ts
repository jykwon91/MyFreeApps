import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import { describe, expect, it } from "vitest";
import { SUPPORT_EMAIL_URL } from "../constants/legal/supportContact";
import { PRIVACY_POLICY } from "../constants/legal/privacyPolicy";
import { TERMS_OF_SERVICE } from "../constants/legal/termsOfService";

const DOCUMENTS = { privacy: PRIVACY_POLICY, terms: TERMS_OF_SERVICE } as const;

function linkTargets(document: LegalDocument) {
  return document.sections.flatMap((section) =>
    section.blocks.flatMap((block) => {
      if (block.type === "subheading") return [];
      const runs = block.type === "list" ? block.items.flat() : block.content;
      return runs.flatMap((run) => (typeof run !== "string" && "link" in run ? [run.link] : []));
    }),
  );
}

describe.each(Object.entries(DOCUMENTS))("the %s document", (_id, document) => {
  it("has a date and uniquely named sections", () => {
    expect(document.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const ids = document.sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only links to sections that exist, and to outside sites over https (the support address aside)", () => {
    for (const link of linkTargets(document)) {
      if (link.kind === "document" && link.anchor) {
        expect(DOCUMENTS[link.documentId].sections.map((section) => section.id)).toContain(link.anchor);
      }
      if (link.kind === "external" && link.url !== SUPPORT_EMAIL_URL) expect(link.url).toMatch(/^https:\/\//);
    }
  });
});
