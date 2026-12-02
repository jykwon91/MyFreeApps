import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

export interface LegalDocumentScreenProps {
  document: LegalDocument;
  /** Opens another legal document of the app, when this one links to it. */
  onOpenDocument: (document: LegalDocumentId) => void;
}
