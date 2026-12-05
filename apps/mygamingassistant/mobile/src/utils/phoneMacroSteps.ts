import { MACRO_STEPS } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { MACRO_MESSAGES } from "../constants/wowMacros";

/** How to make a macro, from a phone: the shared steps, with the phone's own way of getting the text across. */
export function phoneMacroSteps(): string[] {
  return MACRO_STEPS.map((step) => (step.id === "paste" ? MACRO_MESSAGES.pasteStep : step.text));
}
