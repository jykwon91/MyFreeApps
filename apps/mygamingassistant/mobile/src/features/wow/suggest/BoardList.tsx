import type { MeTooState } from "@mygamingassistant/api-client/wow/types/featureRequests/meTooState";
import type { PublicStory } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStory";
import { useTheme } from "@platform/mobile";
import type { ComponentRef } from "react";
import { View } from "react-native";
import BoardCard from "./BoardCard";

interface BoardListProps {
  stories: readonly PublicStory[];
  mine: ReadonlySet<string>;
  highlight: string | null;
  meToo: MeTooState;
  /** Called with the highlighted card's view, for the screen to bring it into view. */
  onHighlightRef: (card: ComponentRef<typeof View> | null) => void;
}

/** The board's cards, one under another. */
export default function BoardList({ stories, mine, highlight, meToo, onHighlightRef }: BoardListProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      {stories.map((story) => (
        <BoardCard
          cardRef={story.id === highlight ? onHighlightRef : undefined}
          highlighted={story.id === highlight}
          key={story.id}
          mine={mine.has(story.id)}
          onToggleVote={() => void meToo.toggle(story.id)}
          story={story}
          voted={meToo.isVoted(story.id)}
          votePending={meToo.isPending(story.id)}
        />
      ))}
    </View>
  );
}
