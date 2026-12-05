/** What a colour says, for each app to draw in its own colours: red, orange, yellow, green and grey. A word always says it too. */
export const TONE_NAME = { danger: "danger", warning: "warning", caution: "caution", success: "success", muted: "muted" } as const;
export type ToneName = (typeof TONE_NAME)[keyof typeof TONE_NAME];
