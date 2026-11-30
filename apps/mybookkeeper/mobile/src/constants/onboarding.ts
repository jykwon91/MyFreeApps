import type { AccessibilityActionInfo } from "react-native";

/**
 * In documents, so it outlives a restart: the workspaces this person has seen answered on this phone. Answered never
 * goes back to unanswered, so those open without waiting for the profile.
 */
export const ONBOARDED_WORKSPACES_FILE = "onboarded-workspaces.json";

/** For device testing and tests: the controls on the first-time tax questions. */
export const ONBOARDING_TEST_IDS = {
  screen: "onboarding-screen",
  skeleton: "onboarding-skeleton",
  workspaceName: "onboarding-workspace-name",
  stepCounter: "onboarding-step-counter",
  situationGroup: "onboarding-situation-group",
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

/** What a screen reader can do to the dependents count: swipe it up or down. */
export const DEPENDENTS_ACTIONS: readonly AccessibilityActionInfo[] = [{ name: "increment" }, { name: "decrement" }];

/** The step indicator's segment thickness. */
export const ONBOARDING_STEP_BAR_HEIGHT = 4;

/** The dependents count, large like the website's. */
export const ONBOARDING_DEPENDENTS_FONT_SIZE = 36;
