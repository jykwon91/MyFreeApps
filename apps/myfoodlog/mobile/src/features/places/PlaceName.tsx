import { useGetPlaceQuery } from "@myfoodlog/api-client/store/placesApi";
import { skipToken } from "@reduxjs/toolkit/query";
import { Text, type TextProps } from "react-native";
import { placeLabel } from "../../utils/placeLabel";
import type { PlaceRef } from "@myfoodlog/api-client/types/outbox/place-ref";

interface PlaceNameProps extends Omit<TextProps, "children"> {
  /** A place on the server by id, or the one a waiting visit will create. */
  placeId?: string;
  placeRef?: PlaceRef | null;
}

/** A place's name, as the server has it, or as the visit waiting to create it says. */
export default function PlaceName({ placeId, placeRef = null, ...textProps }: PlaceNameProps) {
  const id = placeId ?? (placeRef?.kind === "server" ? placeRef.place_id : undefined);
  const place = useGetPlaceQuery(id ?? skipToken);
  const queuedName = placeRef?.kind === "queued" ? placeRef.place.name : null;
  return <Text {...textProps}>{placeLabel(queuedName, place.data?.name, place.isLoading)}</Text>;
}
