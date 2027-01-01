import { useMortgagesPages } from "@mybookkeeper/api-client/hooks/useMortgagesPages";
import type { MortgagesPagesState } from "@mybookkeeper/api-client/types/mortgage/mortgages-pages-state";
import { useMemo } from "react";
import { pagedChoices } from "../../lib/pagedChoices";
import type { PagedChoices } from "../../types/PagedChoices";
import { mortgageChoiceLabel } from "./mortgageChoiceLabel";

/** Every mortgage the person tracks, a page at a time, for the account form's link. */
export function useMortgageChoices(): PagedChoices<MortgagesPagesState> {
  const pages = useMortgagesPages();
  const { mortgages } = pages;
  const options = useMemo(() => mortgages.map((mortgage) => ({ value: mortgage.id, label: mortgageChoiceLabel(mortgage) })), [mortgages]);
  return pagedChoices(pages, options);
}
