/** The Share button under a plan that lives in a link: the share sheet carries the link to wherever the person sends it. */
export const SHARE_PLAN_MESSAGES = {
  share: "Share plan",
  sharing: "Sharing…",
  shareName: (subject: string): string => `Share ${subject}`,
  shareFailed: (subject: string): string => `Couldn't share the ${subject}. Try again.`,
} as const;
