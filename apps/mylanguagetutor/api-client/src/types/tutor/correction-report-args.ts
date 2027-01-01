/** Body of POST /feedback/corrections: which correction was flagged, by id and position only. */
export interface CorrectionReportArgs {
  turn_id: string;
  correction_index: number;
}
