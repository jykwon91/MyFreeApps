import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

const DOCUMENT_PATHS: Record<LegalDocumentId, string> = {
  privacy: "/privacy",
  terms: "/terms",
};

/** The website address of a legal document, at one of its sections when given. */
export function legalDocumentPath(document: LegalDocumentId, anchor?: string): string {
  const path = DOCUMENT_PATHS[document];
  return anchor ? `${path}#${anchor}` : path;
}
