import { useId } from "react";
import { Switch } from "@platform/ui";
import { RECIPE_VISIBILITY_MESSAGES as MESSAGES } from "@myrecipes/api-client/constants/recipeVisibility";
import type { ShareRecipeFieldProps } from "@/types/share-recipe-field-props";

/** The "Share publicly" switch with a line saying what the current setting means. */
export default function ShareRecipeField({ value, onChange, isLoading }: ShareRecipeFieldProps) {
  const labelId = useId();
  const hintId = useId();
  const isPublic = value === "public";
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-medium">{MESSAGES.label}</p>
        <p id={hintId} className="text-xs text-muted-foreground">
          {isPublic ? MESSAGES.publicNote : MESSAGES.privateNote}
        </p>
      </div>
      <Switch
        aria-labelledby={labelId}
        aria-describedby={hintId}
        data-testid="share-recipe-switch"
        checked={isPublic}
        isLoading={isLoading}
        onCheckedChange={(next) => onChange(next ? "public" : "private")}
      />
    </div>
  );
}
