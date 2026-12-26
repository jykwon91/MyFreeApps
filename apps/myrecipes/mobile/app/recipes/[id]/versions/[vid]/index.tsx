import { VERSION_VIEW_MESSAGES } from "../../../../../src/constants/versions";
import VersionScreen from "../../../../../src/features/versions/VersionScreen";
import ValidRoute from "../../../../../src/features/routing/ValidRoute";

export default function VersionRoute() {
  return (
    <ValidRoute title={VERSION_VIEW_MESSAGES.screenTitle} uuids={["id", "vid"]}>
      <VersionScreen />
    </ValidRoute>
  );
}
