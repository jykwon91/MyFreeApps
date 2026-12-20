import { MY_PROFESSION_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { MyProfessionState } from "@mygamingassistant/api-client/wow/types/trainers/myProfessionState";
import { SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import UserRound from "lucide-react-native/icons/user-round";
import { Text, View } from "react-native";
import { TRAINER_NOTE_ICON_SIZE, TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface MyProfessionLineProps {
  state: MyProfessionState;
  professionLabel: string;
  pageFactionLabel: string;
}

/** Whose character marks the recipes below, or how to pick one. */
export default function MyProfessionLine({ state, professionLabel, pageFactionLabel }: MyProfessionLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  useAnnouncement(state.kind === "loading" ? MY_PROFESSION_COPY.loading : undefined, "polite");
  const line = { fontSize: fontSize.md, color: colors.foreground } as const;
  const change = (
    <WowLink href={MY_PROFESSION_COPY.characterPath}>
      {(open) => <TextLink label={state.kind === "none" ? MY_PROFESSION_COPY.pick : MY_PROFESSION_COPY.change} onPress={open} />}
    </WowLink>
  );
  if (state.kind === "loading") {
    return (
      <Text style={{ ...line, color: colors.mutedForeground }} testID={TRAINER_TEST_IDS.mine}>
        {MY_PROFESSION_COPY.loading}
      </Text>
    );
  }
  if (state.kind === "error") {
    return (
      <View testID={TRAINER_TEST_IDS.mine}>
        <SectionError isRetrying={state.retrying} message={MY_PROFESSION_COPY.error} onRetry={state.retry} retryLabel={TRAINERS_MESSAGES.retry} retryingLabel={TRAINERS_MESSAGES.retrying} />
        {change}
      </View>
    );
  }
  if (state.kind === "none") {
    return (
      <View testID={TRAINER_TEST_IDS.mine}>
        <Text style={line}>{MY_PROFESSION_COPY.none}</Text>
        {change}
      </View>
    );
  }
  if (state.kind === "not-learned") {
    return (
      <View testID={TRAINER_TEST_IDS.mine}>
        <Text style={line}>{MY_PROFESSION_COPY.notLearned(state.characterName, professionLabel)}</Text>
        {change}
      </View>
    );
  }
  const { mine, lastLogin, otherFaction } = state;
  return (
    <View style={{ gap: spacing.xs }} testID={TRAINER_TEST_IDS.mine}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <UserRound color={colors.primary} size={TRAINER_NOTE_ICON_SIZE} />
        <Text style={{ ...line, flex: 1, fontWeight: "600" }}>{MY_PROFESSION_COPY.ready(mine.characterName, professionLabel, mine.skill, mine.maxSkill)}</Text>
      </View>
      {change}
      {otherFaction ? <Text style={line}>{MY_PROFESSION_COPY.otherFaction(mine.characterName, otherFaction, pageFactionLabel)}</Text> : null}
      {lastLogin ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MY_PROFESSION_COPY.asOf(relativeTime(lastLogin))}</Text> : null}
    </View>
  );
}
