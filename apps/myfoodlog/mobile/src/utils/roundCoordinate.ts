import { MANUAL_PLACE_COORDINATE_DECIMALS } from "@myfoodlog/api-client/constants/limits";

/** A coordinate to about 110 m: all the phone keeps of where it was, in memory or waiting in the outbox. */
export function roundCoordinate(value: number): number {
  const scale = 10 ** MANUAL_PLACE_COORDINATE_DECIMALS;
  return Math.round(value * scale) / scale;
}
