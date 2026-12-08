import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { LoadingRegion, SectionError, Skeleton, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import { formatSavedTime } from "../../../utils/formatSavedTime";
import type { BattleNetTicks } from "../../../hooks/useBattleNetTicks";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

function ChangeCharacter({ label }: { label: string }) {
  return <WowLink href={CHARACTER_PAGE_PATH}>{(open) => <TextLink label={label} onPress={open} />}</WowLink>;
}

/** The one helper line under the intro: where the ticks come from, by the selected character's state. */
export default function BattleNetQuestsLine({ ticks }: { ticks: BattleNetTicks }) {
  const { colors, spacing, fontSize } = useTheme();
  const { state, savedAt } = ticks;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  useAnnouncement(state.kind === "not-found" ? BEFORE_YOU_GO_MESSAGES.battleNetNotFound(state.characterName) : undefined, "polite", { onChangeOnly: true });
  const when = savedAt === null ? "" : formatSavedTime(savedAt);
  function body() {
    switch (state.kind) {
      case "none":
        return (
          <>
            <Text style={muted}>{BEFORE_YOU_GO_MESSAGES.ticksHint}</Text>
            <ChangeCharacter label={BEFORE_YOU_GO_MESSAGES.pickCharacter} />
          </>
        );
      case "loading":
        if (savedAt !== null) return <Text style={muted}>{BEFORE_YOU_GO_MESSAGES.battleNetSavedLoading(ticks.characterName ?? "", when)}</Text>;
        return (
          <LoadingRegion label={BEFORE_YOU_GO_MESSAGES.battleNetLoading} style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.sm} width="85%" />
            <Skeleton height={fontSize.sm} width="40%" />
          </LoadingRegion>
        );
      case "error":
        return (
          <SectionError
            isRetrying={state.retrying}
            message={savedAt === null ? BEFORE_YOU_GO_MESSAGES.battleNetErrorOwn(ticks.characterName) : BEFORE_YOU_GO_MESSAGES.battleNetSavedError(ticks.characterName ?? "", when)}
            onRetry={state.retry}
            retryLabel={BEFORE_YOU_GO_MESSAGES.checkAgain}
            retryingLabel={BEFORE_YOU_GO_MESSAGES.checkingAgain}
          />
        );
      case "not-found":
        return (
          <>
            <Text accessibilityRole="alert" style={muted}>{BEFORE_YOU_GO_MESSAGES.battleNetNotFound(state.characterName)}</Text>
            <ChangeCharacter label={BEFORE_YOU_GO_MESSAGES.changeCharacter} />
          </>
        );
      case "ready":
        return (
          <>
            <Text style={muted}>{BEFORE_YOU_GO_MESSAGES.battleNetReady(state.characterName)}</Text>
            <ChangeCharacter label={BEFORE_YOU_GO_MESSAGES.changeCharacter} />
          </>
        );
    }
  }
  return (
    <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.battleNet}>
      {body()}
    </View>
  );
}
