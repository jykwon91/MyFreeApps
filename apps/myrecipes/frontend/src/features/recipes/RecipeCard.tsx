import { formatCount } from "@platform/core/utils/count";
import { Link } from "react-router-dom";
import { GitBranch } from "lucide-react";
import { Badge, formatDate } from "@platform/ui";
import StarRating from "@/features/recipes/StarRating";
import { RECIPE_CARD_COPY } from "@myrecipes/api-client/constants/recipeCardCopy";
import { RECIPE_VISIBILITY_MESSAGES } from "@myrecipes/api-client/constants/recipeVisibility";
import { RECIPE_BYLINE } from "@myrecipes/api-client/constants/recipeByline";
import type { RecipeSummary } from "@myrecipes/api-client/types/recipe/recipe";
import { versionBadgeLabel } from "@myrecipes/api-client/utils/versionBadgeLabel";

interface Props {
  recipe: RecipeSummary;
}

/**
 * A single recipe in the list grid. Surfaces the data points that answer
 * "which recipe, how evolved, how good, how recently cooked": title, latest
 * version number, and version count for everyone; plus best rating and
 * last-cooked date for the owner only.
 *
 * Public-read / auth-write: the recipe library is public, so cards render for
 * every visitor. The star-rating and last-cooked block is owner-private — it's
 * omitted entirely (not dashed) for other people's recipes, and cards show a
 * "by {owner}" attribution when the owner's display name is known.
 */
export default function RecipeCard({ recipe }: Props) {
  const versionLabel = versionBadgeLabel(recipe.latest_version_number);

  return (
    <Link
      to={`/recipes/${recipe.id}`}
      className="bg-card border rounded-lg p-5 flex flex-col gap-3 hover:border-primary/50 hover:shadow-sm transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold leading-tight line-clamp-2">{recipe.title}</h2>
        <Badge label={versionLabel} color="blue" />
      </div>

      {recipe.description ? (
        <p className="text-sm text-muted-foreground line-clamp-2">
          {recipe.description}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground/60 italic">No description</p>
      )}

      <div className="mt-auto flex items-center justify-between pt-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <GitBranch className="w-4 h-4" aria-hidden />
          {formatCount(recipe.version_count, "version")}
        </span>
        {recipe.is_owner && <StarRating value={recipe.best_rating} showEmptyDash />}
      </div>

      {recipe.is_owner && (
        <div className="text-xs text-muted-foreground">
          {recipe.last_cooked_at
            ? RECIPE_CARD_COPY.lastCooked(formatDate(recipe.last_cooked_at))
            : RECIPE_CARD_COPY.notCooked}
        </div>
      )}

      {recipe.is_owner ? (
        <div>
          {recipe.visibility === "public" ? (
            <Badge label={RECIPE_VISIBILITY_MESSAGES.sharedBadge} color="green" />
          ) : (
            <Badge label={RECIPE_VISIBILITY_MESSAGES.privateBadge} color="gray" />
          )}
        </div>
      ) : null}

      {recipe.owner_display_name ? (
        <div className="text-xs text-muted-foreground/80">
          {RECIPE_BYLINE.byOwner(recipe.owner_display_name)}
        </div>
      ) : null}
    </Link>
  );
}
