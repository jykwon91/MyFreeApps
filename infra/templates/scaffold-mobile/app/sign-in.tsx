import { RequiredSignInScreen } from "@platform/mobile";
import { useRouter } from "expo-router";
import { APP_NAME } from "../src/constants/app";

// An invite-only app passes registration="invite_only" instead of onCreateAccount, deletes app/register.tsx and its
// stack screen, and maps /register in screen-map.yaml to a not_on_mobile reason.
export default function SignInRoute() {
  const router = useRouter();
  return (
    <RequiredSignInScreen
      appName={APP_NAME}
      onCreateAccount={() => router.push("/register")}
      onForgotPassword={() => router.push("/forgot-password")}
    />
  );
}
