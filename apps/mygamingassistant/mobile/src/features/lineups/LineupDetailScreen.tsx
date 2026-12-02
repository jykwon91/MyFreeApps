import { ValidRouteParams } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { LINEUP_MESSAGES } from "../../constants/gameBoard";
import LineupDetail from "./LineupDetail";

/** The route's screen: the lineup in the link, once the link is known to hold a well-formed id. */
export default function LineupDetailScreen() {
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
        <LineupDetail id={id} />
      </ValidRouteParams>
    </>
  );
}
