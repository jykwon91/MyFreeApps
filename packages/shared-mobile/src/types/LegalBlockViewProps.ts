import type { LegalBlock } from "@platform/core/types/legal/legal-block";
import type { LegalDocumentId } from "@platform/core/types/legal/legal-document-id";

export interface LegalBlockViewProps {
  block: LegalBlock;
  onOpenDocument: (document: LegalDocumentId) => void;
}
