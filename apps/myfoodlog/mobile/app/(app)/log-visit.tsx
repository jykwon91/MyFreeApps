import { Stack } from "expo-router";
import { LOG_VISIT_COPY } from "../../src/constants/logVisit";
import LogVisitScreen from "../../src/features/logVisit/LogVisitScreen";

export default function LogVisitRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: LOG_VISIT_COPY.title, headerBackTitle: LOG_VISIT_COPY.backTitle }} />
      <LogVisitScreen />
    </>
  );
}
