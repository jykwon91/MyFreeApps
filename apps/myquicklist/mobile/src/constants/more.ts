export const MORE_COPY = {
  signOut: "Sign out",
  signingOut: "Signing out…",
  confirmTitle: "Sign out of MyQuickList?",
  confirmBody: "You'll need your email and password to sign back in on this phone.",
  cancel: "Cancel",
  account: "Account",
  signedInAs: (email: string) => `Signed in as ${email}`,
  exportData: "Export my data",
  exportingData: "Exporting…",
  deleteAccount: "Delete account",
  apiHost: (host: string) => `API host: ${host}`,
} as const;
