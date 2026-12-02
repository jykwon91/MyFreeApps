import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

/** The route name of each legal document's screen, as the stack knows it. */
export const LEGAL_DOCUMENT_SCREENS = {
  privacy: "privacy",
  terms: "terms",
} as const satisfies Record<LegalDocumentId, string>;

export const PRIVACY_ROUTE = `/${LEGAL_DOCUMENT_SCREENS.privacy}`;
export const TERMS_ROUTE = `/${LEGAL_DOCUMENT_SCREENS.terms}`;

/** The path of each legal document, for a link from one document to another. */
export const LEGAL_DOCUMENT_ROUTES = {
  privacy: PRIVACY_ROUTE,
  terms: TERMS_ROUTE,
} as const satisfies Record<LegalDocumentId, string>;

/** The route parameter that names the section of a legal document to scroll to. */
export const LEGAL_SECTION_PARAM = "section";

/** The route parameter that changes with each link, so a second link to the same section scrolls again. */
export const LEGAL_REQUEST_PARAM = "request";
