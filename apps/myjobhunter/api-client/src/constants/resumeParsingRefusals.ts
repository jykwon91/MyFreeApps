/**
 * The reasons the server stores on a resume job it kept but did not read because AI was off for
 * the user or its daily cap was spent. Fixed text (no relative time) and the same strings as
 * `AI_PARSING_NOT_ENABLED_MESSAGE` / `AI_PARSING_DEFERRED_MESSAGE` in the backend's
 * `app/core/ai_quota_messages.py`; a backend test keeps the two in step.
 */
export const RESUME_PARSING_REFUSALS: readonly string[] = [
  "AI parsing is not enabled yet.",
  "Your file is saved but not read: today's AI limit is used up. Upload it again after the daily reset (midnight UTC).",
];
