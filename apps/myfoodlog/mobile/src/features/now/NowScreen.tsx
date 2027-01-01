import { EmptyState } from "@platform/mobile";
import { NOW_COPY } from "../../constants/now";

/** The first tab. Empty until visits exist. */
export default function NowScreen() {
  return <EmptyState body={NOW_COPY.body} heading={NOW_COPY.heading} />;
}
