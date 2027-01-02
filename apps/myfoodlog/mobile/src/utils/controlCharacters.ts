const TAB = 0x09;
const LINE_FEED = 0x0a;
const CARRIAGE_RETURN = 0x0d;
const LAST_C0 = 0x1f;
const DELETE = 0x7f;
const LAST_C1 = 0x9f;

function isControl(character: string): boolean {
  const code = character.charCodeAt(0);
  return code <= LAST_C0 || (code >= DELETE && code <= LAST_C1);
}

function isLineBreakOrTab(character: string): boolean {
  const code = character.charCodeAt(0);
  return code === TAB || code === LINE_FEED || code === CARRIAGE_RETURN;
}

/** A name or address as the server takes it: one line of plain text. It refuses a control character, and a refused row can never be sent. */
export function singleLine(text: string): string {
  return [...text].map((character) => (isControl(character) ? " " : character)).join("").replace(/\s+/g, " ").trim();
}

/** Notes as the server takes them: line breaks and tabs stay, no other control character does. */
export function noteText(text: string): string {
  return [...text].filter((character) => !isControl(character) || isLineBreakOrTab(character)).join("").trim();
}
