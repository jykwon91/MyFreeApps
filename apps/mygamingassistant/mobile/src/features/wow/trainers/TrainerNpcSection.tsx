import type { RankTrainer } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import { RANK_RECIPES_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { useTheme } from "@platform/mobile";
import { useContext } from "react";
import { Text } from "react-native";
import { TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import RankTrainerList from "../shared/RankTrainerList";
import SectionCard from "../shared/SectionCard";
import { SelectTrainerContext } from "../shared/SelectTrainerContext";

interface TrainerNpcSectionProps {
  /** "Mage", "Pet", "Tailoring": the section reads "<name> trainers". */
  name: string;
  trainers: readonly RankTrainer[];
  zoneId: number | null;
  /** Shown when your faction has none in the data. */
  emptyMessage: string;
}

/** A titled list of trainers for your faction, capitals first, each with where it stands and its coordinates. */
export default function TrainerNpcSection({ name, trainers, zoneId, emptyMessage }: TrainerNpcSectionProps) {
  const { colors, fontSize } = useTheme();
  const canSelect = useContext(SelectTrainerContext) !== null;
  return (
    <SectionCard title={TRAINERS_MESSAGES.trainersFor(name)}>
      {canSelect && trainers.length ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RANK_RECIPES_COPY.trainerHint}</Text> : null}
      {trainers.length ? (
        <RankTrainerList label={name} trainers={trainers} zoneId={zoneId} />
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{emptyMessage}</Text>
      )}
    </SectionCard>
  );
}
