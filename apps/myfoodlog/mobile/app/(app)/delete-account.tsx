import { DeleteAccountScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { DELETE_ACCOUNT_COPY } from "../../src/constants/deleteAccount";
import { MORE_TAB } from "../../src/constants/tabs";

export default function DeleteAccountRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: DELETE_ACCOUNT_COPY.title, headerBackTitle: MORE_TAB.title }} />
      <DeleteAccountScreen warning={DELETE_ACCOUNT_COPY.warning} />
    </>
  );
}
