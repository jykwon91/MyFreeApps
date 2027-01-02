import { Stack, useLocalSearchParams } from "expo-router";
import { FINISH_VISIT_COPY } from "../../src/constants/finishVisit";
import FinishVisitScreen from "../../src/features/finishVisit/FinishVisitScreen";

export default function FinishVisitRoute() {
  const { clientId } = useLocalSearchParams<{ clientId: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: FINISH_VISIT_COPY.title, headerBackTitle: FINISH_VISIT_COPY.backTitle }} />
      <FinishVisitScreen visitClientId={clientId} />
    </>
  );
}
