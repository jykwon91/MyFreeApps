import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { playersAskedLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import { isSitePath, isVotableStatus } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestGuards";
import { operatorNoteLead } from "@mygamingassistant/api-client/wow/lib/featureRequests/storyCardText";
import type { PublicStory } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStory";
import { useTheme } from "@platform/mobile";
import type { ComponentRef, Ref } from "react";
import { Text, View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import MeTooButton from "./MeTooButton";
import StoryCardView from "./StoryCardView";

interface BoardCardProps {
  story: PublicStory;
  mine: boolean;
  highlighted: boolean;
  voted: boolean;
  votePending: boolean;
  onToggleVote: () => void;
  cardRef?: Ref<ComponentRef<typeof View>>;
}

/** A story on the board: the story, the operator's note, the shipped link where the app has the page, and how many asked, with "Me too". */
export default function BoardCard({ story, mine, highlighted, voted, votePending, onToggleVote, cardRef }: BoardCardProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <StoryCardView cardRef={cardRef} expanded={false} highlighted={highlighted} mine={mine} status={story.status} story={story}>
      {story.operator_note !== null ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
          <Text style={{ fontWeight: "500" }}>{operatorNoteLead(story.status)}</Text>
          {story.operator_note}
        </Text>
      ) : null}
      {story.status === "shipped" && story.shipped_path !== null && isSitePath(story.shipped_path) ? (
        <WowLink href={story.shipped_path}>{(open) => <TextLink isSmall label={SUGGEST_UI.shippedLink} onPress={open} />}</WowLink>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }} testID={SUGGEST_TEST_IDS.votes}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{playersAskedLabel(story.vote_count)}</Text>
        {isVotableStatus(story.status) ? <MeTooButton count={story.vote_count} onToggle={onToggleVote} pending={votePending} title={story.title} voted={voted} /> : null}
      </View>
    </StoryCardView>
  );
}
