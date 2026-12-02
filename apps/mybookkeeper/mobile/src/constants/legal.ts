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

/** The route parameter that changes with each link, so a second link to the same section scrolls again. */
export const LEGAL_REQUEST_PARAM = "request";

/** The title of the More tab, which names the back button of a screen opened from it. */
export const LEGAL_BACK_TITLE_DEFAULT = "More";

/** The route name of the tabs, which sit under a screen opened from a tab. */
export const TABS_ROUTE_NAME = "(tabs)";
