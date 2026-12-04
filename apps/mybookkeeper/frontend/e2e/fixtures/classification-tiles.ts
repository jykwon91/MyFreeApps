import type { Locator } from "@playwright/test";

export type PropertyClassification = "investment" | "primary_residence" | "second_home" | "unclassified";

const TILE_LABELS: Record<PropertyClassification, string> = {
  investment: "Investment Property",
  primary_residence: "Primary Residence",
  second_home: "Second Home",
  unclassified: "Not Sure Yet",
};

/** The property forms' classification tile: one radio of a radio group. */
export function classificationTile(form: Locator, classification: PropertyClassification): Locator {
  return form.getByRole("radio", { name: TILE_LABELS[classification] });
}
