import { FLIGHT_MODE, type FlightMode } from "../../worldMap/directions";

/** The directions' words that the website and the phone both say. */
export const DIRECTIONS_COPY = {
  heading: "Directions",
  button: "Directions",
  directionsTo: (name: string) => `Directions to ${name}`,
  close: "Close",
  closeLabel: "Close directions",
  from: "From",
  to: "To",
  endpointPlaceholder: "Town, NPC or coordinates",
  yourLocation: "Your location",
  chooseOnMap: "Choose on map",
  /** "Choose on map" under each end's name, on the website. */
  clickPrompts: { start: "Click where you're starting", destination: "Click where you're going" },
  swap: "Swap start and destination",
  setAsMyLocation: "Set as my location",
  showOnMap: "Show on map",
  needStart: "Enter a starting point to see directions.",
  noRoute: (from: string, to: string, faction: string) =>
    `I couldn't find a route from ${from} to ${to} for the ${faction}. Walking, the flight paths you've chosen, boats, zeppelins and the tram don't connect them.`,
  routeReady: (steps: number) => `Route ready: ${steps} ${steps === 1 ? "step" : "steps"}`,
  noKnownRoute: "No known route from here — this area's travel isn't in the game data yet.",
  findingWalk: "Finding the walking route…",
  walkLoadFailed: "Couldn't load the walking routes, so walks are straight lines.",
  walkAppOutdated: "The walking routes have changed in a way this version of the app can't read, so walks are straight lines. Update the app to get them.",
  retry: "Retry",
  stepsLabel: "Directions",
  stepByStep: (count: number) => `Step by step (${count})`,
  straightWalks: "Some walks are straight lines — go around hills, water and hostile camps.",
  groundWalks:
    "Walks follow the ground from the game's own map data and keep clear of the other faction's towns — monsters on the way are still yours to watch.",
  flightsDiscover: "Flight paths must be discovered first: talk to each flight master once on foot before you can fly there.",
  transportLoop: "Boats, zeppelins and the tram run on a loop — wait at the stop if one just left.",
  flightPaths: "Flight paths",
  flightOptions: [
    { id: FLIGHT_MODE.all, label: "All" },
    { id: FLIGHT_MODE.known, label: "Only ones I know" },
    { id: FLIGHT_MODE.none, label: "None" },
  ] satisfies readonly { id: FlightMode; label: string }[],
  flightsNone: "Routes use walking, boats, zeppelins and the Deeprun Tram.",
  flightsNoneTicked: "No flight paths ticked — routes use walking, boats, zeppelins and the tram until you tick the ones you've found.",
  flightsTicked: (known: number, total: number) => `Your flight paths — ${known} of ${total} ticked`,
  tickAll: "Tick all",
  untickAll: "Untick all",
  tickAllOn: (continent: string) => `Tick all flight paths on ${continent}`,
  untickAllOn: (continent: string) => `Untick all flight paths on ${continent}`,
  otherZone: "Other",
  insideTitle: (name: string) => (name ? `Inside ${name}` : "Inside"),
  insideStartYou: "You",
  insideStartWayIn: "Way in",
  insideEndWayOut: "Way out",
  insideSketchLabel: (where: string, steps: number, yards: number) => `Sketch of the way through ${where}: ${steps} steps, about ${yards} yards`,
  sketchNorthMark: "N ↑",
  sketchNorthUp: "North up.",
  sketchLighterHigher: " Lighter route is higher up.",
  sketchCaption: " Levels stacked on one another overlap — the numbered lines are the directions.",
} as const;

/** The words the route layer names its marks with (screen readers on the website; the phone's marks are named in its steps). */
export const ROUTE_LAYER_COPY = {
  stop: (number: number, label: string) => `Step ${number}: ${label}`,
  start: (label: string) => `Start: ${label}`,
  destination: (label: string) => `Destination: ${label}`,
  /** The letters on the start and destination marks. */
  startMark: "A",
  endMark: "B",
} as const;
