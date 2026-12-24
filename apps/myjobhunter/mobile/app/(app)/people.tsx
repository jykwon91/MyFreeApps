import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { Stack, useLocalSearchParams } from "expo-router";
import { PHONE_PEOPLE_MESSAGES } from "../../src/constants/people";
import PeopleScreen from "../../src/features/people/PeopleScreen";

export default function PeopleRoute() {
  const { due } = useLocalSearchParams<{ due?: string }>();
  const askedForDue = due !== undefined;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: MESSAGES.pageTitle, headerBackTitle: PHONE_PEOPLE_MESSAGES.backTitle }} />
      {/* A new way in (More, or the Dashboard's count) starts the screen over on its own filter. */}
      <PeopleScreen askedForDue={askedForDue} key={askedForDue ? "due" : "all"} />
    </>
  );
}
