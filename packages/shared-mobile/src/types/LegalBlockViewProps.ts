import type { LegalBlock } from "@platform/core/types/legal/legal-block";
import type { OpenLegalDocument } from "./OpenLegalDocument";

export interface LegalBlockViewProps {
  block: LegalBlock;
  onOpenDocument: OpenLegalDocument;
}
