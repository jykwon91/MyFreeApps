import { ValidRouteParams } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { PACKAGES_MESSAGES } from "../../constants/packages";
import PackageDetail from "./PackageDetail";

/** The route's screen: the package in the link, once the link is known to hold a well-formed id. */
export default function PackageDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "" }} />
      <ValidRouteParams
        backLabel={PACKAGES_MESSAGES.backToPackages}
        body={PACKAGES_MESSAGES.notFoundBody}
        fallbackRoute="/packages"
        heading={PACKAGES_MESSAGES.notFoundHeading}
        uuids={["id"]}
      >
        <PackageDetail id={id} />
      </ValidRouteParams>
    </>
  );
}
