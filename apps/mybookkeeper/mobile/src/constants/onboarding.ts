import type { Href } from "expo-router";

/** Where the onboarding route goes once the questions are answered, as the website goes to its home page. */
export const ONBOARDING_DONE_ROUTE: Href = "/";

/** For device testing and tests: the controls on the first-time tax questions. */
export const ONBOARDING_TEST_IDS = {
  screen: "onboarding-screen",
  stepCounter: "onboarding-step-counter",
  situation: (value: string) => `onboarding-situation-${value}`,
  filingStatus: (value: string) => `onboarding-filing-${value}`,
  dependentsCount: "onboarding-dependents-count",
  decrease: "onboarding-dependents-decrease",
  increase: "onboarding-dependents-increase",
  back: "onboarding-back",
  next: "onboarding-next",
  signOut: "onboarding-sign-out",
  switchWorkspace: "onboarding-switch-workspace",
} as const;

/** The step indicator's segment thickness. */
export const ONBOARDING_STEP_BAR_HEIGHT = 4;

/** The dependents count, large like the website's. */
export const ONBOARDING_DEPENDENTS_FONT_SIZE = 36;
