import { LIBRARY_EMPTY } from "@mygamingassistant/api-client/wow/data/library/libraryConfig";
import { LIBRARY_REWARDS_COPY } from "@mygamingassistant/api-client/wow/data/library/libraryCopy";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { LibraryQuest } from "@mygamingassistant/api-client/wow/types/library/libraryQuest";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LIBRARY_MESSAGES, LIBRARY_TEST_IDS } from "../../../constants/wowLibrary";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import LibraryRewardItem from "./LibraryRewardItem";

interface LibraryRewardsProps {
  quests: readonly LibraryQuest[];
  icons: WowIconFile | null;
}

/** "Turning books in": one line for what isn't known, then each reward quest (a link once the app has the quest page) and what it gives. */
export default function LibraryRewards({ quests, icons }: LibraryRewardsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.md, color: colors.mutedForeground };
  return (
    <View testID={LIBRARY_TEST_IDS.rewards}>
      <SectionCard title={LIBRARY_REWARDS_COPY.heading}>
        <Text style={muted}>{LIBRARY_MESSAGES.turnInUnknown}</Text>
        {quests.length === 0 ? <Text style={muted}>{LIBRARY_EMPTY.noRewardQuest}</Text> : null}
        {quests.map((quest) => (
          <View key={quest.id} style={{ gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border }} testID={LIBRARY_TEST_IDS.quest}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
              <WowLink
                fallback={<Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{quest.title}</Text>}
                href={questPageHref(quest.id)}
              >
                {(open) => <TextLink label={quest.title} onPress={open} />}
              </WowLink>
              <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LIBRARY_REWARDS_COPY.level(quest.level)}</Text>
              <ProvenanceBadge date={quest.seenOn} provenance={PROVENANCE.seen} />
            </View>
            {quest.choices.length > 0 ? (
              <View>
                <Text style={muted}>{LIBRARY_REWARDS_COPY.chooseOne}</Text>
                {quest.choices.map((item) => (
                  <LibraryRewardItem icons={icons} item={item} key={item.id} />
                ))}
              </View>
            ) : null}
            {quest.rewards.length > 0 ? (
              <View>
                <Text style={muted}>{LIBRARY_REWARDS_COPY.alsoGet}</Text>
                {quest.rewards.map((item) => (
                  <LibraryRewardItem icons={icons} item={item} key={item.id} />
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </SectionCard>
    </View>
  );
}
