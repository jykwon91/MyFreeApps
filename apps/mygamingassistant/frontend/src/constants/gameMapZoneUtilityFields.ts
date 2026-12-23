import type { GameMapZoneUtilityField } from "@/types/lineup/gameMapZoneUtilityField";
import type { GameMapZoneUtilityVariant } from "@/types/lineup/gameMapZoneUtilityVariant";

interface FieldCopy {
  label: string;
  /** First-<option> text when the field is usable. */
  placeholder: string;
}

/** Visible label and choose-prompt of each select, per variant. */
export const FIELD_COPY: Record<
  GameMapZoneUtilityVariant,
  Record<GameMapZoneUtilityField, FieldCopy>
> = {
  compact: {
    game: { label: "Game", placeholder: "— choose a game —" },
    map: { label: "Map", placeholder: "— choose a map —" },
    utility: { label: "Utility type", placeholder: "— choose a utility —" },
    standZone: { label: "Stand zone", placeholder: "— choose a zone —" },
    targetZone: { label: "Target zone", placeholder: "— choose a zone —" },
  },
  form: {
    game: { label: "Game", placeholder: "Select game…" },
    map: { label: "Map", placeholder: "Select map…" },
    utility: { label: "Utility type", placeholder: "Select utility…" },
    standZone: { label: "Stand zone (where you throw from)", placeholder: "Select zone…" },
    targetZone: { label: "Target zone (where it lands)", placeholder: "Select zone…" },
  },
};

/** Shown in a dependent select's first option until its parent is chosen. */
export const PICK_GAME_FIRST = "— pick a game first —";
export const PICK_MAP_FIRST = "— pick a map first —";
export const LOADING_OPTIONS = "Loading…";
