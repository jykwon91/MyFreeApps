import type { LegalDocumentId } from "../../types/legal/legal-document-id";
import type { LegalInline } from "../../types/legal/legal-inline";

type LegalLink = Extract<LegalInline, { link: unknown }>;

export function bold(text: string): LegalInline {
  return { bold: text };
}

export function code(text: string): LegalInline {
  return { code: text };
}

export function externalLink(text: string, url: string): LegalLink {
  return { link: { kind: "external", url }, text };
}

export function documentLink(text: string, documentId: LegalDocumentId, anchor?: string): LegalLink {
  return { link: { kind: "document", documentId, anchor }, text };
}

export function pageLink(text: string, path: string): LegalLink {
  return { link: { kind: "page", path }, text };
}
