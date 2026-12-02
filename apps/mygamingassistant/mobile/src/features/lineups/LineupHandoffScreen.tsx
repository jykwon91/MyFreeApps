import { ValidRouteParams } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { LINEUP_MESSAGES } from "../../constants/gameBoard";
import LineupHandoff from "./LineupHandoff";

/** A lineup's link, such as one shared from the website: the phone has no lineup page yet, so the website shows it. */
export default function LineupHandoffScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "" }} />
      <ValidRouteParams
        backLabel={LINEUP_MESSAGES.backToGames}
        body={LINEUP_MESSAGES.notFoundBody}
        fallbackRoute="/"
        heading={LINEUP_MESSAGES.notFoundHeading}
        uuids={["id"]}
      >
        <LineupHandoff id={id} />
      </ValidRouteParams>
    </>
  );
}
