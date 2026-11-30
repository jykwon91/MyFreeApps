export const ONBOARDING_WAY_OUT_MESSAGES = {
  switchWorkspace: "Switch workspace",
  signOut: "Sign out",
  switched: (name: string) => `You're now in ${name}.`,
} as const;

export const ONBOARDING_WAY_OUT_TEST_IDS = {
  signOut: "onboarding-sign-out",
  switchWorkspace: "onboarding-switch-workspace",
} as const;
