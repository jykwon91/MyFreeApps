import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { Stack, useLocalSearchParams } from "expo-router";
import PeopleScreen from "../../src/features/people/PeopleScreen";

export default function PeopleRoute() {
  const { due } = useLocalSearchParams<{ due?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: MESSAGES.pageTitle }} />
      <PeopleScreen askedForDue={due !== undefined} />
    </>
  );
}
