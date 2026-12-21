import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { formatCount } from "@mygamingassistant/api-client/wow/lib/character/formatCount";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { LegacyChallenge } from "@mygamingassistant/api-client/wow/types/legacy/legacyChallenge";
import { useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text } from "react-native";
import { LEGACY_CHALLENGE_ICON_SIZE, LEGACY_MESSAGES, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import CheckRow from "../checklists/CheckRow";
import GameIcon from "../shared/GameIcon";

interface LegacyChallengeRowProps {
  challenge: LegacyChallenge;
  isDone: boolean;
  onToggle: (challenge: LegacyChallenge) => void;
}

/** One challenge: a tick box, its icon, its title and what to do, and the points it earns. */
function LegacyChallengeRow({ challenge, isDone, onToggle }: LegacyChallengeRowProps) {
  const { colors, fontSize } = useTheme();
  return (
    <CheckRow
      accessibilityLabel={LEGACY_MESSAGES.tickLabel(challenge.title, formatCount(challenge.points, "point", "points"))}
      hint={challenge.text}
      isChecked={isDone}
      label={challenge.title}
      leading={<GameIcon icon={fileIcon(challenge.icon)} size={LEGACY_CHALLENGE_ICON_SIZE} />}
      onToggle={() => onToggle(challenge)}
      testID={LEGACY_TEST_IDS.challenge}
      trailing={<Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{LEGACY_COPY.challenges.points(challenge.points)}</Text>}
    />
  );
}

export default memo(LegacyChallengeRow);
