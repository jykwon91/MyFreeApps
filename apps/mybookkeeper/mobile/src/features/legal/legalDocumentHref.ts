import type { Href } from "expo-router";
import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";
import { LEGAL_DOCUMENT_ROUTES, LEGAL_FROM_PARAM, LEGAL_REQUEST_PARAM, LEGAL_SECTION_PARAM } from "../../constants/legal";

/**
 * Where a link to a legal document goes. It carries where the reader came from, for the back button, and,
 * for a section, the section plus a fresh request id, since the document is a single screen that a second
 * link to the same section would otherwise leave as it is.
 */
export function legalDocumentHref(document: LegalDocumentId, from: string, anchor?: string): Href {
  const pathname = LEGAL_DOCUMENT_ROUTES[document];
  const params = anchor
    ? { [LEGAL_FROM_PARAM]: from, [LEGAL_SECTION_PARAM]: anchor, [LEGAL_REQUEST_PARAM]: String(Date.now()) }
    : { [LEGAL_FROM_PARAM]: from };
  return { pathname, params };
}
