import { LIST_STATE_LABEL } from "@myfoodlog/api-client/constants/listStates";
import { formatCount } from "../utils/formatCount";

export const PLACES_COPY = {
  heading: "No places yet",
  body: "Restaurants you log will collect here, so you can find them again.",
  goBackHeading: "Nowhere to go back to yet",
  goBackBody: "When you say you'd go back to a place, it will wait here.",
  skipHeading: "Nothing on your skip list",
  skipBody: "Places you'd rather not return to will wait here.",
  noMatchesHeading: "Nothing found",
  noMatchesBody: "No dish, note or place matches that. Try fewer words.",
  filterAll: "All",
  filterGoBack: LIST_STATE_LABEL.go_back,
  filterSkip: LIST_STATE_LABEL.skip,
  filtersLabel: "Show places",
  searchLabel: "Search your visits",
  searchPlaceholder: "Dish, note or place",
  lovedOnly: "Loved only",
  loadFailed: "Couldn't load your places.",
  searchFailed: "Couldn't search your visits.",
  retry: "Try again",
  retrying: "Trying again…",
  loadMore: "Load more",
  loadingMore: "Loading…",
  loadMoreFailed: "Couldn't load more.",
  shown: (count: number) => `${formatCount(count)} shown`,
  placeLoading: "Loading…",
  placeUnavailable: "A place",
  openPlace: (name: string) => `Open ${name}`,
  unknownDish: "Visit",
} as const;

export const PLACE_DETAIL_COPY = {
  backTitle: "Places",
  loadFailed: "Couldn't load this place.",
  retry: "Try again",
  retrying: "Trying again…",
  listHeading: "Your list",
  listLabel: "Where this place is on your lists",
  listSaved: "List updated.",
  listFailed: "Couldn't update the list. Try again.",
  visitsHeading: "Visits",
  noVisits: "No visits yet.",
  visitsFailed: "Couldn't load the visits.",
  attribution: "© OpenStreetMap contributors",
  loadMore: "Load more visits",
  loadingMore: "Loading…",
} as const;

export const VISIT_CARD_COPY = {
  loved: "Loved it",
  dishesLoadFailed: "Couldn't load the dishes.",
  photosLoadFailed: "Couldn't load this photo.",
  photoLabel: (index: number, total: number) => `Photo ${index} of ${total}`,
  retryPhotos: "Try again",
  wouldReturnYes: "Would go back",
  wouldReturnNo: "Would skip",
} as const;
