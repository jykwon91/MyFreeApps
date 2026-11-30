import { router } from "expo-router";
import { ONBOARDING_DONE_ROUTE } from "../../src/constants/onboarding";
import OnboardingScreen from "../../src/features/onboarding/OnboardingScreen";

/** The website's /onboarding. The gate shows the same screen to anyone who has to answer it; this opens it directly. */
export default function OnboardingRoute() {
  return <OnboardingScreen onFinished={() => router.replace(ONBOARDING_DONE_ROUTE)} />;
}
