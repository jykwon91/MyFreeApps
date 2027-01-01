export const AI_PERMISSION_FILE = "ai-permission.json";
/** Raise this when what goes to the AI changes, so everyone is asked again. */
export const AI_PERMISSION_VERSION = 2;

export const AI_PERMISSION_ASK_TITLE = "Let Claude read your files and data?";
export const AI_PERMISSION_ALLOWED_TITLE = "Claude reads your files and data";
export const AI_PERMISSION_ASKED_AGAIN =
  "The list you answered before left some things out: mortgage, insurance and utility readings, lease templates, tax advice and Gmail. Please read the list below and choose again.";
export const AI_PERMISSION_WHAT_IS_SENT =
  "To do the things below, I send your information to Claude, an AI made by Anthropic. It can include names, addresses, account details and amounts. Allowing covers all of these:";
export const AI_PERMISSION_DATA_KINDS = [
  "Receipts, invoices and other documents: the photo or PDF you add, or ask me to read again. I also save it to your MyBookkeeper account.",
  "Mortgage statements, insurance policies and utility bills: the whole file you pick, to fill in a form from it.",
  "Lease templates: the full text of a template you upload, to suggest its placeholders.",
  "Tax advice: when you ask for it, your tax return details, your properties (names and locations), your transactions (vendor, description, amount), rental bookings, investment sales and the tax situations on your profile.",
  "Gmail, once you connect it: the attachments on the emails I import and, for emails with no attachment I can read, the subject and text of the email.",
] as const;
export const AI_PERMISSION_LIMITS =
  "I only send these when you ask, apart from two things: Gmail, which is checked every day until you disconnect it in Integrations, and re-reads of documents already saved, which an administrator can start. We use Anthropic's standard API and haven't opted in to any data-training program.";
export const AI_PERMISSION_NOT_ALLOWED_STATE =
  "I won't send any of this to Claude from this phone unless you allow it. You can change this any time in More.";
export const AI_PERMISSION_ALLOWED_STATE =
  "This is allowed on this phone. If you stop, I won't send anything new from this phone, and that doesn't take back what I've already sent. It doesn't stop Gmail: disconnect that in Integrations.";
export const AI_PERMISSION_NOT_COVERED =
  "Savings research is separate: it has its own switch in Savings. Messages from your public inquiry form also get a spam check by Claude, with email addresses and phone numbers removed.";
export const AI_PERMISSION_STOPPED = "I've stopped sending anything new to Claude from this phone.";
export const AI_PERMISSION_STOPPED_GMAIL = `${AI_PERMISSION_STOPPED} Gmail is still read daily until you disconnect it.`;
export const AI_PERMISSION_GMAIL_STILL_READ =
  "Gmail is connected, so it is still read every day, and sent to Claude, until you disconnect it in Integrations.";
export const AI_PERMISSION_OPEN_INTEGRATIONS = "Open Integrations";
