import { ValidRouteParams, type ValidRouteParamsProps } from "@platform/mobile";
import { Stack } from "expo-router";
import { INVALID_LINK_FALLBACK_ROUTE, INVALID_LINK_MESSAGES } from "../../constants/invalidLink";

/**
 * A route's screen, shown only when the link's ids and years are well formed. `title` is the header
 * for the "can't find that" state, which would otherwise show the route's file name; the screen
 * itself sets the same title once it opens.
 */
export default function ValidRoute({ title, ...props }: Pick<ValidRouteParamsProps, "uuids" | "years" | "integers" | "children"> & { title: string }) {
  return (
    <>
      <Stack.Screen options={{ title }} />
      <ValidRouteParams {...props} backLabel={INVALID_LINK_MESSAGES.backLabel} body={INVALID_LINK_MESSAGES.body} fallbackRoute={INVALID_LINK_FALLBACK_ROUTE} heading={INVALID_LINK_MESSAGES.heading} />
    </>
  );
}
