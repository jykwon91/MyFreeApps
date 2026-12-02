import type { LEGAL_REQUEST_PARAM, LEGAL_SECTION_PARAM } from "../constants/legal";

export type LegalParams = {
  [LEGAL_SECTION_PARAM]?: string;
  [LEGAL_REQUEST_PARAM]?: string;
};
