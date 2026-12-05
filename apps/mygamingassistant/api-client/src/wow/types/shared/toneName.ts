/** What a colour says, for each app to draw in its own colours. A word always says it too. */
export const TONE_NAME = { danger: "danger", warning: "warning", neutral: "neutral", success: "success" } as const;
export type ToneName = (typeof TONE_NAME)[keyof typeof TONE_NAME];
