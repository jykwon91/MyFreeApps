/** A total's label, with its currency in brackets once the totals span more than one currency. */
export function financialAccountTotalLabel(label: string, currency: string, showCurrency: boolean): string {
  return showCurrency ? `${label} (${currency})` : label;
}
