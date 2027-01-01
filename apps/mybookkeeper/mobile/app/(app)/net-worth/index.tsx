import { NET_WORTH_MESSAGES } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { Stack } from "expo-router";
import NetWorthScreen from "../../../src/features/netWorth/NetWorthScreen";

export default function NetWorthRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: NET_WORTH_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <NetWorthScreen />
    </>
  );
}
