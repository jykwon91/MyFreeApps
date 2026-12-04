import type { TrainerSubject } from "./trainerSubject";

/** One heading in the trainers picker ("Classes", "Crafting", …). */
export interface TrainerSubjectGroup {
  label: string;
  subjects: readonly TrainerSubject[];
}
