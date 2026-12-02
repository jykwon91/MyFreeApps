import type { Href } from "expo-router";
import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";
import { LEGAL_DOCUMENT_ROUTES, LEGAL_REQUEST_PARAM, LEGAL_SECTION_PARAM } from "../../constants/legal";

/**
 * Where a link to a legal document goes. For a section it carries the section plus a fresh request id, since
 * the document is a single screen that a second link to the same section would otherwise leave as it is.
 */
export function legalDocumentHref(document: LegalDocumentId, anchor?: string): Href {
  const pathname = LEGAL_DOCUMENT_ROUTES[document];
  return anchor ? { pathname, params: { [LEGAL_SECTION_PARAM]: anchor, [LEGAL_REQUEST_PARAM]: String(Date.now()) } } : pathname;
}
