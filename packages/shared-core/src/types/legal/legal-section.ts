import type { LegalBlock } from "./legal-block";

export interface LegalSection {
  /** Names the section so another document can link to it. */
  id: string;
  /** Left out for an introduction that sits above the first heading. */
  heading?: string;
  blocks: readonly LegalBlock[];
}
