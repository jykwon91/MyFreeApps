import { LoadingButton, useSignOutThisPhone, useToast } from "@platform/mobile";
import { SIGN_OUT_MESSAGES } from "../../constants/signOut";
import type { SignOutButtonProps } from "../../types/SignOutButtonProps";

/** Signs this phone out, for screens shown in place of the app, where More can't be reached. */
export default function SignOutButton({ disabled = false, testID }: SignOutButtonProps) {
  const { showToast } = useToast();
  const signOut = useSignOutThisPhone(({ message, variant }) => showToast(message, variant));
  return (
    <LoadingButton disabled={disabled} loadingText={SIGN_OUT_MESSAGES.busy} onPress={signOut} testID={testID} variant="ghost">
      {SIGN_OUT_MESSAGES.label}
    </LoadingButton>
  );
}
