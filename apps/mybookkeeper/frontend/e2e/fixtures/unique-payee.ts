import { randomInt } from "crypto";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const SUFFIX_LENGTH = 10;

/**
 * A payee name no other test shares. Letters only: the server reads digits at the
 * end of a payee as a payment reference and drops them, so a timestamp suffix
 * leaves every run's rule with the same name.
 */
export function uniquePayee(label: string): string {
  const suffix = Array.from({ length: SUFFIX_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return `${label} ${suffix}`;
}
