/** The shape of `data/clientEnchants.json`, written by `backend/scripts/wow_sim_items`. */
export interface ClientEnchantFile {
  readonly source: string;
  readonly clientBuild: string;
  readonly attribution: string;
  readonly columns: readonly string[];
  readonly enchants: readonly (readonly unknown[])[];
}
