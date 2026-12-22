/** The phone map's canvas, and the size of the map picture fitted into it whole (zoom 1), in points. */
export interface MapFrame {
  width: number;
  height: number;
  frameWidth: number;
  frameHeight: number;
  /** How much of the canvas's bottom is covered (the picked place's card): what's under it can't be seen. */
  obscuredBottom: number;
}
