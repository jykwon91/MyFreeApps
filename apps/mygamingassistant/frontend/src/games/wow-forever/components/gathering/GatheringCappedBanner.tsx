import { AlertBox } from "@platform/ui";
import TrainerMapLink from "@/games/wow-forever/components/professions/TrainerMapLink";
import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { cappedBody, cappedTitle } from "@mygamingassistant/api-client/wow/gathering/cappedText";
import type { CappedRank } from "@mygamingassistant/api-client/wow/types/gathering/cappedRank";

interface GatheringCappedBannerProps {
  capped: CappedRank;
  trainer: TrainerNpc;
}

/** "You're capped at 75" — your skill won't go up until you train the next rank. */
export default function GatheringCappedBanner({ capped, trainer }: GatheringCappedBannerProps) {
  return (
    <AlertBox variant="warning">
      <div className="space-y-1" data-testid="capped-banner">
        <p className="font-semibold">{cappedTitle(capped.current.cap)}</p>
        <p>{cappedBody(capped.next.name, trainer.name, trainer.where)}</p>
        <TrainerMapLink npc={trainer} />
      </div>
    </AlertBox>
  );
}
