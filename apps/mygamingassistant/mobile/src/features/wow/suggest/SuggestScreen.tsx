import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { useSuggestPage } from "@mygamingassistant/api-client/wow/hooks/featureRequests/useSuggestPage";
import { useTheme } from "@platform/mobile";
import { useRef, type ComponentRef } from "react";
import { Text, TextInput } from "react-native";
import { SUGGEST_TEST_ID, SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import FeatureBoard from "./FeatureBoard";
import PendingIdeas from "./PendingIdeas";
import SuggestionCard from "./SuggestionCard";

/**
 * The website's /wow-forever/suggest page: tell me what's missing. The form comes first; the public board below shows what others
 * asked for (and takes a "Me too"), so a player can see whether their idea is already there.
 */
export default function SuggestScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, fontSize } = useTheme();
  const page = useSuggestPage();
  const { submit, aboutYou, myIdeas, highlightStory } = page;
  const ideaRef = useRef<ComponentRef<typeof TextInput>>(null);

  function writeIdea() {
    // A question being answered keeps its place: the idea box is not on screen then, and starting over would drop it.
    if (submit.view.view === "clarify") return;
    if (submit.view.view !== "compose") submit.startOver();
    // After a result the box is drawn again on the next render.
    requestAnimationFrame(() => ideaRef.current?.focus());
  }

  return (
    <WowFormScroll testID={SUGGEST_TEST_ID}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={SUGGEST_TEST_IDS.intro}>
        {SUGGEST_COPY.subtitle}
      </Text>
      <SuggestionCard aboutYou={aboutYou} ideaRef={ideaRef} onEditIdea={() => ideaRef.current?.focus()} onViewOnBoard={highlightStory} submit={submit} />
      <PendingIdeas ideas={myIdeas.pending} />
      <FeatureBoard onWriteIdea={writeIdea} page={page} />
    </WowFormScroll>
  );
}
