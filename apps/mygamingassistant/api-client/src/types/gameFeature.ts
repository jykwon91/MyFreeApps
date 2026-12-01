import type { FeatureCategoryId } from "./featureCategoryId";

/** One page of a companion game, listed in its menus. */
export interface GameFeature {
  path: `/${string}`;
  title: string;
  description: string;
  /**
   * Lucide icon name used in the sidebar nav and anywhere icon-driven UI renders
   * this feature (e.g. a collapsed icon-rail). Injected as a ReactNode at the
   * component layer — keep this package free of JSX / React imports.
   */
  iconName: string;
  /** `FeatureCategory.id` of the group this page sits in (sidebar headings + hub sections). */
  category: FeatureCategoryId;
}
