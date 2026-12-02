import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";
import type { LegalInline } from "@platform/core/types/legal/legal-inline";

export interface LegalInlineTextProps {
  inline: LegalInline;
  onOpenDocument: (document: LegalDocumentId) => void;
}
