import type { MacroStepId } from "./macroStepId";

/** One step of making a macro in game. The id lets an app word a step for its own device. */
export interface MacroStep {
  id: MacroStepId;
  text: string;
}
