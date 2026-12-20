import { LoadingButton, useToast } from "@platform/mobile";
import { Keyboard, Share } from "react-native";
import { SHARE_PLAN_MESSAGES } from "../../../constants/wowSharePlan";

interface SharePlanButtonProps {
  /** The plan's link, shared as the message. */
  url: string;
  /** What the plan is called in the button's name and the failure message ("Legacy plan"). */
  subject: string;
}

/** Opens the share sheet with a plan's link. */
export default function SharePlanButton({ url, subject }: SharePlanButtonProps) {
  const { showToast } = useToast();

  async function share(): Promise<void> {
    Keyboard.dismiss();
    try {
      await Share.share({ message: url });
    } catch {
      showToast(SHARE_PLAN_MESSAGES.shareFailed(subject), "error");
    }
  }

  return (
    <LoadingButton accessibilityLabel={SHARE_PLAN_MESSAGES.shareName(subject)} loadingText={SHARE_PLAN_MESSAGES.sharing} onPress={share} variant="secondary">
      {SHARE_PLAN_MESSAGES.share}
    </LoadingButton>
  );
}
