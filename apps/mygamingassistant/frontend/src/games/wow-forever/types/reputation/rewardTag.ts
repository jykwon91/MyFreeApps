/** Who a reward is good for: your class, one of your professions, anyone, or not you. */
export const REWARD_TAG = { class: "class", profession: "profession", general: "general", other: "other" } as const;
export type RewardTag = (typeof REWARD_TAG)[keyof typeof REWARD_TAG];
