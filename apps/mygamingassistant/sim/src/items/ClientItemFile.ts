/** The shape of `data/clientItems.json`, written by `backend/scripts/wow_sim_items`. */
export interface ClientItemFile {
  readonly source: string;
  readonly clientBuild: string;
  readonly attribution: string;
  readonly sets: Readonly<
    Record<string, { readonly name: string; readonly bonuses: readonly (readonly (string | number)[])[] }>
  >;
  readonly columns: readonly string[];
  readonly items: readonly (readonly unknown[])[];
}
