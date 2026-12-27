import { Stack, useLocalSearchParams } from "expo-router";
import { PHONE_DISCOVER_PEOPLE_MESSAGES as PHONE } from "../../../src/constants/discoverPeople";
import DiscoverPeopleScreen from "../../../src/features/discover/DiscoverPeopleScreen";
import ValidRoute from "../../../src/features/routing/ValidRoute";
import { firstParam } from "../../../src/lib/firstParam";

export default function DiscoverPeopleRoute() {
  const params = useLocalSearchParams<{ companyId: string | string[]; roleTitle?: string | string[] }>();
  const companyId = firstParam(params.companyId) ?? "";
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: PHONE.fallbackTitle, headerBackTitle: PHONE.backTitle }} />
      <ValidRoute uuids={["companyId"]}>
        <DiscoverPeopleScreen companyId={companyId} roleTitle={firstParam(params.roleTitle)} />
      </ValidRoute>
    </>
  );
}
