import { LoadingButton } from "@platform/ui";
import { WELCOME_MANUAL_SHARE_PAUSED_MESSAGES as MESSAGES } from "@mybookkeeper/api-client/constants/welcomeManualSharePaused";

export interface WelcomeManualSharePausedNoticeProps {
  isMaking: boolean;
  /** Another change to the share (stopping it) is in flight. */
  disabled: boolean;
  onMakeNewLink: () => void;
}

/** Tells the host their share link was paused by wrong codes, with the one action that ends it. */
export default function WelcomeManualSharePausedNotice({
  isMaking,
  disabled,
  onMakeNewLink,
}: WelcomeManualSharePausedNoticeProps) {
  return (
    <div
      role="status"
      className="rounded-md border border-amber-300 bg-amber-50 p-3 space-y-2 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
      data-testid="share-paused-banner"
    >
      <p className="text-sm">{MESSAGES.banner}</p>
      <LoadingButton
        size="sm"
        isLoading={isMaking}
        loadingText={MESSAGES.making}
        disabled={disabled}
        onClick={onMakeNewLink}
        className="min-h-[44px]"
        data-testid="make-new-share-link-button"
      >
        {MESSAGES.makeNewLink}
      </LoadingButton>
    </div>
  );
}
