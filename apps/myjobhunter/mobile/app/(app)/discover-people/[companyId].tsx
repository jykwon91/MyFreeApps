import { DISCOVER_PEOPLE_MESSAGES } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import { Stack, useLocalSearchParams } from "expo-router";
import { PHONE_DISCOVER_PEOPLE_MESSAGES as PHONE } from "../../../src/constants/discoverPeople";
import DiscoverPeopleScreen from "../../../src/features/discover/DiscoverPeopleScreen";
import ValidRoute from "../../../src/features/routing/ValidRoute";

export default function DiscoverPeopleRoute() {
  const { companyId, companyName, roleTitle } = useLocalSearchParams<{ companyId: string; companyName?: string; roleTitle?: string }>();
  const title = companyName ? DISCOVER_PEOPLE_MESSAGES.title(companyName) : PHONE.fallbackTitle;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title, headerBackTitle: PHONE.backTitle }} />
      <ValidRoute uuids={["companyId"]}>
        <DiscoverPeopleScreen companyId={companyId} companyName={companyName ?? null} roleTitle={roleTitle} />
      </ValidRoute>
    </>
  );
}
