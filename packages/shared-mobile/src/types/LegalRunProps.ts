import type { LegalInline } from "@platform/core/types/legal/legal-inline";
import type { OpenLegalDocument } from "./OpenLegalDocument";

export interface LegalRunProps {
  content: readonly LegalInline[];
  onOpenDocument: OpenLegalDocument;
}
