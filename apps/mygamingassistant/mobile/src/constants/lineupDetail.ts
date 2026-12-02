/** Every lineup picture and clip is a 16:9 frame, as on the website. */
export const LINEUP_PANE_ASPECT_RATIO = 16 / 9;

/** The aim picture is magnified about its centre, where the crosshair is, as on the website. */
export const AIM_ZOOM_SCALE = 2;

/** The pane labels sit over the picture, so they keep their own dark backing in light and dark themes. */
export const PANE_LABEL_BACKGROUND = "rgba(0, 0, 0, 0.6)";
export const PANE_LABEL_COLOR = "#ffffff";

/** How many stand-ins the loading screen draws for the chips under the heading. */
export const LINEUP_SKELETON_CHIPS = 3;

export const LINEUP_DETAIL_MESSAGES = {
  fallbackTitle: "Lineup",
  loading: "Loading lineup",
  loadFailed: "Couldn't load this lineup.",
  pictureFailed: "Picture didn't load",
  notesHeading: "Notes",
  noScreenshot: "No screenshot",
  noClip: "No clip yet",
  placedTitle: "Placed, no throw",
  placedCaption: "Mounted in place",
  landsIn: "Lands in",
  unknownZone: "—",
  clipSuffix: "looping clip",
} as const;
