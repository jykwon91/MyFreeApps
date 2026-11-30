export interface OnboardingScreenProps {
  /**
   * After the answers are saved. The gate needs nothing: the saved profile lets the app in. The onboarding route,
   * opened directly, goes home.
   */
  onFinished?: () => void;
  /** Sign out and Switch workspace, for the gate, where More can't be reached. */
  showWayOut?: boolean;
}
