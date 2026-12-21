import { Link } from "react-router-dom";
import StoryCard from "@/games/wow-forever/components/featureRequests/StoryCard";
import MeTooButton from "@/games/wow-forever/components/featureRequests/MeTooButton";
import { isSitePath, isVotableStatus } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestGuards";
import { operatorNoteLead } from "@mygamingassistant/api-client/wow/lib/featureRequests/storyCardText";
import { playersAskedLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { PublicStory } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStory";

interface FeatureRequestCardProps {
  story: PublicStory;
  mine: boolean;
  highlighted: boolean;
  voted: boolean;
  votePending: boolean;
  onToggleVote: () => void;
}

/** A story on the board: the story, the operator's note, the shipped link, and how many asked — with "Me too". */
export default function FeatureRequestCard({ story, mine, highlighted, voted, votePending, onToggleVote }: FeatureRequestCardProps) {
  return (
    <StoryCard story={story} status={story.status} mine={mine} expanded={false} highlighted={highlighted}>
      {story.operator_note !== null ? (
        <p className="text-sm">
          <span className="font-medium">{operatorNoteLead(story.status)}</span>
          {story.operator_note}
        </p>
      ) : null}
      {story.status === "shipped" && story.shipped_path !== null && isSitePath(story.shipped_path) ? (
        <Link to={story.shipped_path} className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary">
          {SUGGEST_UI.shippedLink}
        </Link>
      ) : null}
      <div data-row="votes" className="flex items-center justify-between gap-2 pt-1">
        <span className="text-sm text-muted-foreground">{playersAskedLabel(story.vote_count)}</span>
        {isVotableStatus(story.status) ? (
          <MeTooButton
            title={story.title}
            count={story.vote_count}
            voted={voted}
            pending={votePending}
            onToggle={onToggleVote}
          />
        ) : null}
      </div>
    </StoryCard>
  );
}
