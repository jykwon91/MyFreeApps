import { REACTION_LABEL, REACTIONS } from "@myfoodlog/api-client/constants/reactions";
import type { Reaction } from "@myfoodlog/api-client/types/reaction";
import { PLACE_NAME_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";

export const LOG_VISIT_COPY = {
  title: "Log a visit",
  backTitle: "Now",
  openButton: "Log a visit",
  save: "Save visit",
  saving: "Saving…",
  pickAPlace: "Pick a place to save this visit.",
  savedOnline: "Visit saved.",
  savedOffline: "Saved on this phone. It will sync when you're back online.",
  outboxFull: "This phone is holding as many visits as it can until they sync. Get a signal to send them, then save this one.",
  storeUnavailable: "Couldn't store this visit on the phone. Try again.",
  signedOut: "You're signed out. Sign in to save this visit.",
  placeHeading: "Where did you eat?",
  reactionHeading: "How was it?",
  dishesHeading: "What did you have?",
  photosHeading: "Photos",
  notesHeading: "Notes",
  wouldReturnHeading: "Would you go back?",
  notesLabel: "Notes",
  notesPlaceholder: "Anything worth remembering",
} as const;

export const PLACE_STEP_COPY = {
  change: "Change place",
  findPlaces: "Find places near me",
  findingPlaces: "Finding places…",
  searchLabel: "Search for a place",
  searchPlaceholder: "Restaurant name",
  searchHint: "Searches OpenStreetMap. Press Search on the keyboard.",
  searching: "Searching…",
  yourPlaces: "Your places",
  loadingYourPlaces: "Searching all your places",
  yourPlacesFailed: "Couldn't search all your places.",
  retry: "Try again",
  retrying: "Trying again…",
  nearbyHeading: "Near you",
  searchResultsHeading: "From OpenStreetMap",
  noResults: "No restaurants found. Try the name, or add the place yourself.",
  addYourself: "Add the place yourself",
  offlineLookup: "Place lookup needs a connection. You can add the place yourself, and it syncs when you're back online.",
  dailyLimit: "Today's place lookups are used up. You can add the place yourself, or pick one of your places.",
  lookupFailed: "Place lookup isn't available right now. Try again, or add the place yourself.",
  pick: (name: string) => `Pick ${name}`,
  chosen: "Place for this visit",
} as const;

export const MANUAL_PLACE_COPY = {
  heading: "Add a place",
  nameLabel: "Place name",
  addressLabel: "Address (optional)",
  cuisineLabel: "Cuisine (optional)",
  use: "Use this place",
  cancel: "Cancel",
  nameRequired: "Enter the place's name.",
  nameTooLong: `Keep the name under ${PLACE_NAME_MAX_LENGTH} characters.`,
} as const;

export const DISH_COPY = {
  nameLabel: "Dish",
  namePlaceholder: "What did you order?",
  add: "Add dish",
  remove: (name: string) => `Remove ${name}`,
  limit: "That's as many dishes as one visit holds.",
  reactionLabel: "How was this dish?",
} as const;

export const PHOTO_COPY = {
  library: "Choose photos",
  camera: "Take a photo",
  adding: "Adding…",
  remove: "Remove photo",
  cameraDenied: "Camera access is off for MyFoodLog. You can choose photos from your library instead.",
  libraryFailed: "Couldn't add that photo. Try another.",
  limit: "That's as many photos as one visit holds.",
  attached: (count: number) => `${count} ${count === 1 ? "photo" : "photos"} added`,
} as const;

export const REACTION_CHOICES: readonly { value: Reaction; label: string }[] = REACTIONS.map((value) => ({ value, label: REACTION_LABEL[value] }));

export const WOULD_RETURN_COPY = {
  yes: "Yes, go back",
  no: "No, skip it",
  label: "Would you go back?",
} as const;

/** How many of the owner's places are offered at once in the place step. */
export const OWN_PLACES_SHOWN = 5;
