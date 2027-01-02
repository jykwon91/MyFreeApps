/** The wording around asking for the phone's position. The OS prompt's own text is in app.json. */
export const LOCATION_COPY = {
  rationaleTitle: "Use your location?",
  rationaleBody:
    "MyFoodLog uses where you are once, when you tap Find places, to suggest the restaurants nearby. It isn't kept, and it isn't tracked afterward. You can always search by name or add the place yourself.",
  centerRationaleBody: "MyFoodLog uses where you are once, when you tap Center on me, to move the map there. It isn't kept, and it isn't tracked afterward.",
  rationaleContinue: "Continue",
  rationaleNotNow: "Not now",
  denied: "Location is off for MyFoodLog, so it can't suggest places near you. You can search by name or add the place yourself.",
  unavailable: "Couldn't find where you are. Try again, search by name, or add the place yourself.",
} as const;

/** How long Find places waits for the phone to say where it is before it gives up and offers the other ways to pick a place. */
export const LOCATION_FIX_TIMEOUT_MS = 10_000;
