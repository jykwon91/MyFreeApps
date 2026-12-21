/** Words for the pending receipts list that only the website uses. */
export const PENDING_RECEIPT_MESSAGES = {
  cantCheckBadge: "Can't check with Gmail",
  reconnectHere: "Go to Integrations → Reconnect Gmail.",
  dismissOtherGmailTitle: "Dismiss this receipt?",
  dismissOtherGmailBody:
    "I'll take it off your list. Only do this if your tenant got it: if they didn't, reconnect that Gmail account and send it instead.",
  autoSendLabel: "Send receipts automatically",
  autoSendHint:
    "When on, I email the tenant a receipt as soon as a payment is attributed to them. This only covers payments attributed after you turn it on. Receipts already waiting below stay here for you to send.",
  autoSendAdminOnly: "Only owners and admins can change this.",
  autoSendGmailNotReady: "Gmail isn't ready, so receipts will wait in this list and I'll retry every hour.",
  autoSendOn: "Got it. I'll send receipts automatically for new payments.",
  autoSendOff: "Automatic receipts are off. New receipts will wait here for you to send.",
  autoSendFailed: "Couldn't update the setting",
  autoSendLoadFailed: "I couldn't load the automatic-sending setting.",
  autoSendSubtitle: "Receipts I couldn't send automatically, or that were waiting before you turned auto-send on.",
  autoSendGaveUp:
    "I tried to email this receipt several times and couldn't, so I've stopped. Check the tenant's email address, then send it yourself.",
  autoSendEmpty: "Nothing waiting. New receipts go out automatically.",
} as const;
