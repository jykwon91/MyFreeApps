import { useLocalSearchParams } from "expo-router";
import PlaceDetailScreen from "../../../src/features/places/PlaceDetailScreen";

export default function PlaceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PlaceDetailScreen placeId={id} />;
}
