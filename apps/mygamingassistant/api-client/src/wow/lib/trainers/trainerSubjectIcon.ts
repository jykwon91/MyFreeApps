import { professionIcon } from "../icons/wowIcons";
import { classIcon } from "../icons/wowIconUrls";
import type { TrainerSubject } from "../../types/trainers/trainerSubject";
import type { WowIcon } from "../../types/icons/wowIcon";

/** A trainers-page subject's in-game icon: the class's, or the profession's. */
export function trainerSubjectIcon(subject: TrainerSubject): WowIcon | null {
  if (subject.kind === "class") return classIcon(subject.id);
  return professionIcon(subject.id);
}
