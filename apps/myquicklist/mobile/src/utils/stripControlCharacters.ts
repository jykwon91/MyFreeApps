const TAB = 9;
const NEWLINE = 10;
const CARRIAGE_RETURN = 13;
const LAST_C0 = 0x1f;
const DEL = 0x7f;
const LAST_C1 = 0x9f;

// Exactly what the server refuses (control_characters.py): C0 but tab, newline and carriage return, DEL, and C1 (NEL included).
function isDisallowed(code: number): boolean {
  if (code <= LAST_C0) return code !== TAB && code !== NEWLINE && code !== CARRIAGE_RETURN;
  return code >= DEL && code <= LAST_C1;
}

/** The text without the control characters the server refuses; tab, newline and carriage return stay. */
export function stripControlCharacters(text: string): string {
  let kept = "";
  for (let index = 0; index < text.length; index += 1) {
    if (!isDisallowed(text.charCodeAt(index))) kept += text[index];
  }
  return kept;
}
