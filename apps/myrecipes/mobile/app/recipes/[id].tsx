import { RECIPE_SCREEN_TITLE } from "../../src/constants/recipes";
import RecipeDetailScreen from "../../src/features/recipes/RecipeDetailScreen";
import ValidRoute from "../../src/features/routing/ValidRoute";

export default function RecipeRoute() {
  return (
    <ValidRoute title={RECIPE_SCREEN_TITLE} uuids={["id"]}>
      <RecipeDetailScreen />
    </ValidRoute>
  );
}
