import type { FoodPageData } from "./foodPageData";

/** The food pages' data while it loads. */
export type FoodPageState =
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; data: FoodPageData };
