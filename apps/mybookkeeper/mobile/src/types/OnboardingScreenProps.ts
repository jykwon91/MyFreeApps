export interface OnboardingScreenProps {
  /**
   * After the answers are saved. The gate needs nothing: the saved profile lets the app in. The onboarding route,
   * opened directly, goes home.
   */
  onFinished?: () => void;
}
