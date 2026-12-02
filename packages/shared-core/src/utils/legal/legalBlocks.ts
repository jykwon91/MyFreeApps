import type { LegalBlock } from "../../types/legal/legal-block";
import type { LegalInline } from "../../types/legal/legal-inline";

export function subheading(text: string): LegalBlock {
  return { type: "subheading", text };
}

export function paragraph(...content: LegalInline[]): LegalBlock {
  return { type: "paragraph", content };
}

/** A small, muted note beside the main text. */
export function aside(...content: LegalInline[]): LegalBlock {
  return { type: "paragraph", content, tone: "aside" };
}

export function list(...items: LegalInline[][]): LegalBlock {
  return { type: "list", items };
}
