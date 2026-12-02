import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

export const PRIVACY_ROUTE = "/privacy";
export const TERMS_ROUTE = "/terms";
export const SUPPORT_ROUTE = "/support-myfreeapps";

/** Where Back goes from these screens, as they open from the More tab. */
export const LEGAL_BACK_TITLE = "More";

/** The screen of each legal document, for a link from one document to another. */
export const LEGAL_DOCUMENT_ROUTES = {
  privacy: PRIVACY_ROUTE,
  terms: TERMS_ROUTE,
} as const satisfies Record<LegalDocumentId, string>;
