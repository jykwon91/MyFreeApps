import { COOK_SCREEN_TITLE } from "../../../src/constants/cook";
import CookScreen from "../../../src/features/cook/CookScreen";
import ValidRoute from "../../../src/features/routing/ValidRoute";

export default function CookRoute() {
  return (
    <ValidRoute title={COOK_SCREEN_TITLE} uuids={["id"]}>
      <CookScreen />
    </ValidRoute>
  );
}
