import type { Dish } from "../dish/dish";
import type { Media } from "../media/media";
import type { Place } from "../place/place";
import type { Visit } from "../visit/visit";

/** What the server answered for each kind of row that reached it. */
export type FoodLogSent = Place | Visit | Dish | Media;
