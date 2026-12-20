import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { playerFactionLabel } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { SPELLBOOK_PATH } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookConfig";
import { CLASS_EXTRA_TRAINERS } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { useSpellbookClass } from "@mygamingassistant/api-client/wow/hooks/useSpellbookClass";
import { useTrainerServices } from "@mygamingassistant/api-client/wow/hooks/useTrainerServices";
import { demonUnlocks, levelUnlocks } from "@mygamingassistant/api-client/wow/lib/trainers/levelUnlocks";
import { serviceTrainers } from "@mygamingassistant/api-client/wow/lib/trainers/serviceTrainers";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES } from "../../../constants/wowTrainers";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import LevelLadder from "./LevelLadder";
import TrainerNpcSection from "./TrainerNpcSection";
import TrainersSkeleton from "./TrainersSkeleton";

interface ClassTrainersProps {
  classId: WowClassId;
  className: string;
  faction: PlayerFaction;
  level: number | null;
  zoneId: number | null;
}

/** A class: what it can learn at each level (Forever's files), then where its trainers stand (Classic). */
export default function ClassTrainers({ classId, className, faction, level, zoneId }: ClassTrainersProps) {
  const { colors, spacing, fontSize } = useTheme();
  const book = useSpellbookClass(classId);
  const services = useTrainerServices();
  const bookData = book.status === "ready" ? book.data : null;
  const servicesData = services.status === "ready" ? services.data : null;
  const extra = CLASS_EXTRA_TRAINERS[classId];
  const ladder = useMemo(() => (bookData ? levelUnlocks(bookData) : []), [bookData]);
  const demonLadder = useMemo(() => (bookData ? demonUnlocks(bookData.demons) : []), [bookData]);
  const classTrainers = useMemo(() => (servicesData ? serviceTrainers(servicesData, SERVICE_KIND.classTrainer, classId, faction) : []), [servicesData, classId, faction]);
  const extraTrainers = useMemo(() => (servicesData && extra ? serviceTrainers(servicesData, extra.kind, null, faction) : []), [servicesData, extra, faction]);

  if (book.status === "error") {
    return <SectionError isRetrying={book.retrying} message={TRAINERS_MESSAGES.spellsFailed} onRetry={book.retry} retryLabel={TRAINERS_MESSAGES.retry} retryingLabel={TRAINERS_MESSAGES.retrying} />;
  }
  if (services.status === "error") {
    return <SectionError isRetrying={services.retrying} message={TRAINERS_MESSAGES.trainersFailed} onRetry={services.retry} retryLabel={TRAINERS_MESSAGES.retry} retryingLabel={TRAINERS_MESSAGES.retrying} />;
  }
  if (!bookData || !servicesData) return <TrainersSkeleton kind="class" />;

  const factionName = playerFactionLabel(faction);
  const heading = { fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground } as const;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.md }} testID={TRAINER_TEST_IDS.unlocks}>
        <Text accessibilityRole="header" style={heading}>
          {TRAINERS_MESSAGES.unlocksHeading}
        </Text>
        <WowLink href={`${SPELLBOOK_PATH}/${classId}`}>{(open) => (
            <View testID={TRAINER_TEST_IDS.link}>
              <TextLink label={TRAINERS_MESSAGES.spellDetails} onPress={open} />
            </View>
          )}</WowLink>
        <Text style={note} testID={TRAINER_TEST_IDS.note}>
          {TRAINERS_MESSAGES.unlocksSource(bookData.clientBuild)}
        </Text>
        <LevelLadder ladder={ladder} level={level} />
      </View>
      {demonLadder.length ? (
        <View style={{ gap: spacing.md }}>
          <Text accessibilityRole="header" style={heading}>
            {TRAINERS_MESSAGES.demonsHeading}
          </Text>
          <Text style={note}>{TRAINERS_MESSAGES.demonsSource(bookData.clientBuild)}</Text>
          <LevelLadder ladder={demonLadder} level={level} />
        </View>
      ) : null}
      <View style={{ gap: spacing.md }} testID={TRAINER_TEST_IDS.where}>
        <Text accessibilityRole="header" style={heading}>
          {TRAINERS_MESSAGES.whereHeading}
        </Text>
        <TrainerNpcSection emptyMessage={TRAINERS_MESSAGES.noClassTrainers(factionName, className)} name={className} trainers={classTrainers} zoneId={zoneId} />
        {extra ? <TrainerNpcSection emptyMessage={TRAINERS_MESSAGES.noExtraTrainers(extra.name, factionName)} name={extra.name} trainers={extraTrainers} zoneId={zoneId} /> : null}
      </View>
    </View>
  );
}
