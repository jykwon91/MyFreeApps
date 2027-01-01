/**
 * What to say when saving a bank Link just connected fails. Link's public token works once and the server
 * spends it before anything else can fail, so no failure is worth retrying with the same answers: the person
 * connects the bank again, or, when no answer came back, checks whether it saved after all.
 */
export const PLAID_CONNECT_FAILURE_MESSAGES = {
  refused: (reason: string) => `The bank wasn't saved: ${reason.replace(/\.$/, "")}. Connect it again to choose differently.`,
  notSaved: "The bank wasn't saved. Connect it again.",
  unknownOutcome: "I couldn't tell whether the bank was saved. Check Connected banks, and connect it again if it isn't there.",
  rateLimited: "The bank wasn't saved: too many bank attempts for now. Wait a while, then connect it again.",
  demo: "Demo workspaces can't connect a bank.",
  notAllowed: "The bank wasn't saved: your role in this workspace can't connect banks.",
} as const;
