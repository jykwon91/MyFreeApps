import { moneyInputError } from "@mybookkeeper/api-client/utils/moneyInputError";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";

/** What's wrong with a typed property value, named once something is typed: an empty field just keeps Save off. */
export function propertyValueProblem(text: string, decimalSeparator: DecimalSeparator): string | undefined {
  return text === "" ? undefined : moneyInputError(text, decimalSeparator);
}
