import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACE_FACTION_LABEL, RACES_TEXT, RACIAL_STATUS } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import type { Race } from "@mygamingassistant/api-client/wow/types/races/race";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import SectionCard from "../shared/SectionCard";
import RaceClassLinks from "./RaceClassLinks";
import RaceStartZoneLine from "./RaceStartZoneLine";
import RacialItem from "./RacialItem";
import RemovedRacials from "./RemovedRacials";

/** A race: faction, where it starts, its classes, every racial it has, and those Forever took away. */
export default function RaceDetail({ race }: { race: Race }) {
  const { colors, spacing, fontSize } = useTheme();
  const current = race.racials.filter((r) => r.status !== RACIAL_STATUS.removed);
  const removed = race.racials.filter((r) => r.status === RACIAL_STATUS.removed);
  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RACE_FACTION_LABEL[race.faction]}</Text>
        {race.newInForever ? <Chip label={RACES_TEXT.newRace} /> : null}
      </View>
      {race.startZone ? <RaceStartZoneLine zone={race.startZone} /> : null}
      <SectionCard title={RACES_COPY.classes}>
        <RaceClassLinks classes={race.classes} newClasses={race.newClasses} />
      </SectionCard>
      <SectionCard title={RACES_COPY.racialsOf(race.name)}>
        {current.map((racial) => (
          <RacialItem key={racial.key} racial={racial} />
        ))}
        <RemovedRacials racials={removed} />
      </SectionCard>
    </>
  );
}
