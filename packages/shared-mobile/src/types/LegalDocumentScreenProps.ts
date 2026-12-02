import type { LegalDocument } from "@platform/core/types/legal/legal-document";
import type { OpenLegalDocument } from "./OpenLegalDocument";

export interface LegalDocumentScreenProps {
  document: LegalDocument;
  /** Opens another legal document of the app, when this one links to it. */
  onOpenDocument: OpenLegalDocument;
  /** The id of a section to scroll to when the screen opens; one the document doesn't have is ignored. */
  scrollToSection?: string;
}
