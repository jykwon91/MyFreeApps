import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES, TRAINERS_SKELETON } from "../../../constants/wowTrainers";

interface TrainersSkeletonProps {
  kind: "class" | "profession";
  /** A crafting profession: the line saying whose character marks its recipes sits under the note. */
  isCrafting?: boolean;
}

/** The loaded page's shape: a heading, its link and note, the level (or rank) cards, then the trainers' card. */
export default function TrainersSkeleton({ kind, isCrafting = false }: TrainersSkeletonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={TRAINERS_MESSAGES.loading} style={{ gap: spacing.md }}>
      <View testID={kind === "class" ? TRAINER_TEST_IDS.unlocks : TRAINER_TEST_IDS.ranks}>
        <Skeleton height={fontSize.lg} width="60%" />
      </View>
      <View testID={TRAINER_TEST_IDS.link}>
        <Skeleton height={fontSize.md} width="45%" />
      </View>
      <View style={{ gap: spacing.xs }} testID={TRAINER_TEST_IDS.note}>
        <Skeleton height={fontSize.sm} width="95%" />
        <Skeleton height={fontSize.sm} width="70%" />
      </View>
      {isCrafting ? (
        <View testID={TRAINER_TEST_IDS.mine}>
          <Skeleton height={fontSize.md} width="75%" />
        </View>
      ) : null}
      {Array.from({ length: TRAINERS_SKELETON.cards }, (_, index) => (
        <View key={index} style={card} testID={kind === "class" ? TRAINER_TEST_IDS.level : TRAINER_TEST_IDS.rank}>
          <Skeleton height={fontSize.lg} width="30%" />
          <Skeleton height={fontSize.md} width="55%" />
          <Skeleton height={fontSize.md} width="40%" />
        </View>
      ))}
      <View style={card} testID={TRAINER_TEST_IDS.where}>
        <Skeleton height={fontSize.lg} width="40%" />
        {Array.from({ length: TRAINERS_SKELETON.npcs }, (_, index) => (
          <View key={index} style={{ gap: spacing.xs }} testID={TRAINER_TEST_IDS.npc}>
            <Skeleton height={fontSize.md} width="50%" />
            <Skeleton height={fontSize.sm} width="70%" />
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
