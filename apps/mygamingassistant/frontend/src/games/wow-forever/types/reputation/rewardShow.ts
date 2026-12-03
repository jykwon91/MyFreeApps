/** The "Show" filter: everything good for you, one tag, or every reward. */
export const REWARD_SHOW = { mine: "mine", class: "class", profession: "profession", general: "general", all: "all" } as const;
export type RewardShow = (typeof REWARD_SHOW)[keyof typeof REWARD_SHOW];
