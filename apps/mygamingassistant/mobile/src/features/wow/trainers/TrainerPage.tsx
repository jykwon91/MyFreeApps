import type { TrainerSubject } from "@mygamingassistant/api-client/wow/types/trainers/trainerSubject";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { isCraftingProfession } from "@mygamingassistant/api-client/wow/lib/guideProfession";
import { lazy, Suspense } from "react";
import { View } from "react-native";
import { useTheme } from "@platform/mobile";
import ClassTrainers from "./ClassTrainers";
import WowIconFileProvider from "../shared/WowIconFileProvider";
import TrainerControls from "./TrainerControls";
import TrainersSkeleton from "./TrainersSkeleton";

// A profession page reads the character's recipe ids (40 KB); a class page never does, and no route file should at start-up.
const ProfessionTrainers = lazy(() => import("./ProfessionTrainers"));

/** One class or profession: your faction (and level, for a class), then what it unlocks and who trains it. */
export default function TrainerPage({ subject }: { subject: TrainerSubject }) {
  const { spacing } = useTheme();
  const [player] = usePlayerSettings();
  return (
    <View style={{ gap: spacing.lg }}>
      <TrainerControls showLevel={subject.kind === "class"} />
      {subject.kind === "class" ? (
        <ClassTrainers classId={subject.id} className={subject.label} faction={player.faction} level={player.level} zoneId={player.zoneId} />
      ) : (
        <Suspense fallback={<TrainersSkeleton isCrafting={isCraftingProfession(subject.id)} kind="profession" />}>
          <WowIconFileProvider>
            <ProfessionTrainers faction={player.faction} label={subject.label} profession={subject.id} zoneId={player.zoneId} />
          </WowIconFileProvider>
        </Suspense>
      )}
    </View>
  );
}
