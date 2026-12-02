import type { Href } from "expo-router";
import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";
import { LEGAL_DOCUMENT_ROUTES, LEGAL_SECTION_PARAM } from "../../constants/legal";

/** Where a link to a legal document goes, at one of its sections when the link names one. */
export function legalDocumentHref(document: LegalDocumentId, anchor?: string): Href {
  const pathname = LEGAL_DOCUMENT_ROUTES[document];
  return anchor ? { pathname, params: { [LEGAL_SECTION_PARAM]: anchor } } : pathname;
}
