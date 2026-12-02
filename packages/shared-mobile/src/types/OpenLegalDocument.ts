import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

/** Opens another legal document of the app, at one of its sections when the link names one. */
export type OpenLegalDocument = (document: LegalDocumentId, anchor?: string) => void;
