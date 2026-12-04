import { RACES_PAGE_PATH, RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text } from "react-native";
import { RACE_MESSAGES } from "../../../constants/wowRaces";

/** A link to a race the game doesn't have: say so, and offer the list in this screen's place. */
export default function UnknownRace() {
  const { colors, fontSize } = useTheme();
  const router = useRouter();
  return (
    <>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{RACES_TEXT.unknownRace}</Text>
      <LoadingButton onPress={() => router.replace(RACES_PAGE_PATH as Href)} variant="secondary">
        {RACE_MESSAGES.seeAllRaces}
      </LoadingButton>
    </>
  );
}
