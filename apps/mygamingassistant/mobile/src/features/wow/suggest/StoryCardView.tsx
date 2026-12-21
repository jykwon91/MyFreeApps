import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { storySentence } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import { showsFeasibilityNote, storyHasDetails } from "@mygamingassistant/api-client/wow/lib/featureRequests/storyCardText";
import type { PublicStoryStatus } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStoryStatus";
import type { StoryText } from "@mygamingassistant/api-client/wow/types/featureRequests/storyText";
import { useTheme } from "@platform/mobile";
import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { Text, View } from "react-native";
import { HIGHLIGHT_BORDER_WIDTH, STORY_SENTENCE_LINES, STORY_TITLE_LINES, SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import TextLink from "../shared/TextLink";
import StoryChipRow from "./StoryChipRow";
import StoryCriteriaList from "./StoryCriteriaList";

interface StoryCardViewProps {
  story: StoryText;
  /** Null for a story that isn't public yet. */
  status: PublicStoryStatus | null;
  mine: boolean;
  /** Show the criteria straight away (the submit result) instead of behind "Show more" (the board). */
  expanded: boolean;
  highlighted?: boolean;
  /** For the screen to find the card, to bring it into view. */
  cardRef?: Ref<ComponentRef<typeof View>>;
  /** Board extras on the card face: the operator's note, the shipped link, the count and "Me too". */
  children?: ReactNode;
}

/**
 * One refined user story: chips, title, "As a…, I want…, so that…", the feasibility note when it can't be built as asked, and its
 * acceptance criteria. Used by the submit result and every board card.
 */
export default function StoryCardView({ story, status, mine, expanded, highlighted = false, cardRef, children }: StoryCardViewProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(expanded);
  const hasDetails = storyHasDetails(story);
  return (
    <View
      collapsable={false}
      ref={cardRef}
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderWidth: highlighted ? HIGHLIGHT_BORDER_WIDTH : 1,
        borderRadius: radius.md,
        borderColor: highlighted ? colors.primary : colors.border,
        backgroundColor: colors.card,
      }}
      testID={SUGGEST_TEST_IDS.story}
    >
      <StoryChipRow area={story.area} feasibility={story.feasibility} mine={mine} status={status} topic={story.topic} />
      <Text accessibilityRole="header" numberOfLines={STORY_TITLE_LINES} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {story.title}
      </Text>
      <Text numberOfLines={isOpen ? undefined : STORY_SENTENCE_LINES} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {storySentence(story)}
      </Text>
      {showsFeasibilityNote(story) ? <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{story.feasibility_note}</Text> : null}
      {isOpen && hasDetails ? (
        <View testID={SUGGEST_TEST_IDS.storyDetails}>
          <StoryCriteriaList criteria={story.acceptance_criteria} followUps={story.follow_ups} />
        </View>
      ) : null}
      {!expanded && hasDetails ? <TextLink isExpanded={isOpen} isSmall label={isOpen ? SUGGEST_UI.showLess : SUGGEST_UI.showMore} onPress={() => setIsOpen((open) => !open)} /> : null}
      {children}
    </View>
  );
}
