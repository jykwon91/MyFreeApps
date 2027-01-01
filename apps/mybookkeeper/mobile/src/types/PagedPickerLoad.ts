import type { PagedListPages } from "./PagedListPages";
import type { PickerLoadState } from "./PickerLoadState";

/** A paged list that can also say it is first loading and how to try again, as a picker's field needs. */
export type PagedPickerLoad = PagedListPages & { isLoading: boolean } & Pick<PickerLoadState, "error" | "refetch">;
