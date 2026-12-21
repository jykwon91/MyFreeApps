import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";

/** Shown beside a disabled AI action for a user outside private testing. */
export default function AiNotEnabledNotice() {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {AI_REFUSAL_MESSAGES.ai_not_enabled}
    </p>
  );
}
