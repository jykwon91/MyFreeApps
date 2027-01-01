import { RequiredSignInScreen } from "@platform/mobile";
import { useRouter } from "expo-router";
import { APP_NAME } from "../src/constants/app";

// Single-user: the backend mounts no /register route, so the screen offers no sign-up (registration="invite_only").
export default function SignInRoute() {
  const router = useRouter();
  return (
    <RequiredSignInScreen
      appName={APP_NAME}
      registration="invite_only"
      onForgotPassword={() => router.push("/forgot-password")}
    />
  );
}
