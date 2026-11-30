import { Banner, useTheme, useToast } from "@platform/mobile";
import { useRef } from "react";
import { ScrollView, Share } from "react-native";
import { WELCOME_MANUAL_SHARE_MESSAGES as MESSAGES } from "../../constants/welcomeManualForms";
import { copyText } from "../../lib/copyText";
import type { WelcomeManualView } from "../../types/WelcomeManualView";
import { useCanWrite } from "../workspace/useCanWrite";
import { manualShareMessage } from "./welcomeManualDisplay";
import WelcomeManualShareState from "./WelcomeManualShareState";
import { useWelcomeManualShare } from "./useWelcomeManualShare";

/** The share link and access code of a manual, with the ways to hand them to a guest. */
export default function WelcomeManualShareBody({ manual, refreshControl }: WelcomeManualView) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const canWrite = useCanWrite();
  const share = useWelcomeManualShare(manual.id, manual.share_token);
  const asking = useRef(false);

  async function copy(text: string, done: string): Promise<void> {
    const copied = await copyText(text);
    showToast(copied ? done : MESSAGES.copyFailed, copied ? undefined : "error");
  }

  async function send(linkToken: string): Promise<void> {
    try {
      await Share.share({ message: manualShareMessage(linkToken, manual.share_pin) });
    } catch {
      showToast(MESSAGES.shareFailed, "error");
    }
  }

  return (
    <ScrollView contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }} contentInsetAdjustmentBehavior="automatic" refreshControl={refreshControl}>
      {share.failure ? <Banner message={share.failure} /> : null}
      <WelcomeManualShareState
        asking={asking}
        canWrite={canWrite}
        manual={manual}
        onCopy={(text, done) => void copy(text, done)}
        onSend={(linkToken) => void send(linkToken)}
        share={share}
      />
    </ScrollView>
  );
}
