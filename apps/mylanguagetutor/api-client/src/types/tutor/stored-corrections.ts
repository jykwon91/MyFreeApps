import type { CorrectionItem } from "./correction-item";
import type { ScenarioState } from "./scenario-state";

/**
 * A turn's saved review, as GET /sessions/{id} returns it: the backend's
 * ``CorrectionsResult`` (app/services/tutor/corrections_mapper.py), which it
 * stores as the turn's ``corrections_json``. Not the bare item list.
 */
export interface StoredCorrections {
  items: CorrectionItem[];
  retry_prompt: string | null;
  scenario_state: ScenarioState;
}
