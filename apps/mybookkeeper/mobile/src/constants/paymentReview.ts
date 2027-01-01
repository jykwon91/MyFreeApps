import { actionFailureCopy } from "../lib/writeFailureCopy";
import type { PersonalTransferCopy } from "../types/PersonalTransferCopy";

export const PAYMENT_REVIEW_SKELETON_ROWS = ["a", "b", "c"];

/** What the server says, word for word. `test_payment_review_details_match_phone.py` keeps these true. */
export const PAYMENT_REVIEW_SERVER_DETAILS = {
  alreadyResolved: "Review item is already resolved",
  noTarget: "No applicant or property specified and no proposed candidate",
  applicantGone: "Applicant not found",
  propertyGone: "Property not found",
} as const;

export const PAYMENT_REVIEW_MESSAGES = {
  loading: "Loading your payments to review",
  couldntLoad: "I couldn't load your payments.",
  checkConnection: "Check your connection and try again.",
  tryAgain: "Try again",
  noneHeading: "You're all caught up.",
  noneBody: "When I can't match a payment to a tenant or property, it shows up here.",
  viewOnly: "You have view-only access, so you can look but not change these.",
  someone: "Someone",
  thisProperty: "this property",
  noTenantGuess: "I couldn't match this to a tenant.",
  noPropertyGuess: "I couldn't tell which property this payout is for.",
  someoneElse: "Someone else",
  whichHouse: "Which house is this rent for?",
  confirmHouse: "Confirm house",
  chooseHouseHint: "Choose a house first",
  anotherProperty: "Another property",
  chooseTenant: "Choose tenant",
  chooseProperty: "Choose property",
  skip: "Skip",
  saving: "Saving…",
  skipping: "Skipping…",
  skipHint: "Asks you to confirm first",
  skipTitle: "Skip this payment?",
  skipBody: "I'll stop asking about it. It stays in your transactions.",
  skipped: "Skipped. The payment is still in your transactions.",
  link: "Link",
  propertySheetTitle: "Which property is this for?",
  noProperties: "You don't have any properties yet. Add one, then come back to link this payment.",
  addProperty: "Add a property",
  unreachable: "I can't reach the server, so I'm not sure that went through. Trying again is safe.",
  viewerRefused: "You have view-only access.",
  gone: "That one's gone. It may have been handled somewhere else.",
  alreadyHandled: "That one was already handled, so there's nothing to do.",
  tenantGone: "I can't find that tenant anymore. Pick someone else.",
  propertyGone: "I can't find that property anymore. Pick another one.",
  noTarget: "I need a tenant or property to link this to. Pick one and try again.",
  couldntSave: "I couldn't save that. Want to try again?",
  personalTransferHint: "Not rent: money from a friend or relative. I'll skip this sender from now on.",
  undo: "Undo",
  undoHint: "Puts this payment back in Payment Review",
} as const;

const PERSONAL_TRANSFER_FAILURE = actionFailureCopy("save that", "safe", {
  noResponse: PAYMENT_REVIEW_MESSAGES.unreachable,
  viewOnly: PAYMENT_REVIEW_MESSAGES.viewerRefused,
  gone: PAYMENT_REVIEW_MESSAGES.gone,
  serverError: PAYMENT_REVIEW_MESSAGES.couldntSave,
  other: PAYMENT_REVIEW_MESSAGES.couldntSave,
});

/** Marking a payment a personal transfer takes it out of the queue, so its Undo puts it back there. */
export const PAYMENT_REVIEW_PERSONAL_TRANSFER_COPY: PersonalTransferCopy = {
  undoHint: PAYMENT_REVIEW_MESSAGES.undoHint,
  markFailure: PERSONAL_TRANSFER_FAILURE,
  unmarkFailure: PERSONAL_TRANSFER_FAILURE,
};
