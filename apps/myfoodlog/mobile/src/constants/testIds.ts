/** testIDs the device tester's flows find things by. */
export const TEST_IDS = {
  signOut: "sign-out",
  exportData: "more-export-data",
  deleteAccount: "more-delete-account",
  tab: (name: string) => `tab-${name}`,
} as const;
