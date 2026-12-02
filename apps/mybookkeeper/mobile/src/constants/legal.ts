import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

export const PRIVACY_ROUTE = "/privacy";
export const TERMS_ROUTE = "/terms";

/** The screen of each legal document, for a link from one document to another. */
export const LEGAL_DOCUMENT_ROUTES = {
  privacy: PRIVACY_ROUTE,
  terms: TERMS_ROUTE,
} as const satisfies Record<LegalDocumentId, string>;

/** The route parameter that names the section of a legal document to scroll to. */
export const LEGAL_SECTION_PARAM = "section";

/** The route parameters that name the section to scroll to, a request id so asking again scrolls again, and where the reader came from. */
export const LEGAL_REQUEST_PARAM = "request";
export const LEGAL_FROM_PARAM = "from";

/** Where a legal document was opened from, other than the More menu, which is the default. */
export const LEGAL_FROM_AI_PERMISSION = "ai-permission";
export const LEGAL_BACK_TITLE_DEFAULT = "More";
export const LEGAL_BACK_TITLES: Readonly<Record<string, string>> = {
  privacy: "Privacy",
  terms: "Terms",
  [LEGAL_FROM_AI_PERMISSION]: "Back",
};
