import type { Dish } from "../dish/dish";
import type { Media } from "../media/media";
import type { Visit } from "./visit";

/** A visit as the lists return it: its place's name, its dishes and its photos come with it. */
export interface VisitWithDetails extends Visit {
  place_name: string;
  dishes: Dish[];
  media: Media[];
}
