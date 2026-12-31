const TAB = 9;
const NEWLINE = 10;
const CARRIAGE_RETURN = 13;
const LAST_C0 = 0x1f;

function isDisallowed(code: number): boolean {
  return code <= LAST_C0 && code !== TAB && code !== NEWLINE && code !== CARRIAGE_RETURN;
}

/** The text without C0 control characters (U+0000 to U+001F) other than \n, \r and \t: the server answers those with a 422. */
export function stripControlCharacters(text: string): string {
  let kept = "";
  for (let index = 0; index < text.length; index += 1) {
    if (!isDisallowed(text.charCodeAt(index))) kept += text[index];
  }
  return kept;
}
