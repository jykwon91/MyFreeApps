import clsx from "clsx";
import type { RewardFit } from "@mygamingassistant/api-client/wow/types/reputation/rewardFit";
import { REWARD_TAG, type RewardTag } from "@mygamingassistant/api-client/wow/types/reputation/rewardTag";

const TAG_STYLE: Readonly<Record<RewardTag, string>> = {
  [REWARD_TAG.class]: "border-primary bg-primary/10 text-foreground",
  [REWARD_TAG.profession]: "border-emerald-600 bg-emerald-600/10 text-foreground",
  [REWARD_TAG.general]: "border-sky-600 bg-sky-600/10 text-foreground",
  [REWARD_TAG.other]: "text-muted-foreground",
};

/** "Warlock" / "Tailoring" / "Anyone" / "Not for you", with why in its title. */
export default function RewardFitChip({ fit }: { fit: RewardFit }) {
  return (
    <span
      title={fit.reason}
      data-testid="reward-fit"
      data-tag={fit.tag}
      className={clsx("inline-block rounded-full border px-2 py-0.5 text-xs font-medium", TAG_STYLE[fit.tag])}
    >
      {fit.label}
    </span>
  );
}
