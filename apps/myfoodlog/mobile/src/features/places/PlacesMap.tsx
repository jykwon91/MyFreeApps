import { EmptyState, LoadingButton, LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { MAP_COPY, MAP_HEIGHT_SHARE } from "../../constants/map";
import { TEST_IDS } from "../../constants/testIds";
import { useAllPlaces } from "../../hooks/useAllPlaces";
import { useCenterOnMe } from "../../hooks/useCenterOnMe";
import type { MapRegion } from "../../types/MapRegion";
import type { PlacesFilter } from "../../types/PlacesFilter";
import { mapPinsOf } from "../../utils/mapPinsOf";
import { pinColorOf } from "../../utils/pinColorOf";
import { regionFor } from "../../utils/regionFor";

/**
 * The owner's saved places on a map (Apple Maps), a pin each, green for go back and red for skip; a tap opens the place.
 * Only places with a position are drawn. The phone's own position is never shown or followed: Center on me looks once.
 */
export default function PlacesMap({ filter }: { filter: PlacesFilter }) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const mapRef = useRef<MapView>(null);
  const places = useAllPlaces(filter);
  const { pins, unmapped } = useMemo(() => mapPinsOf(places.items), [places.items]);
  const initialRegion = useMemo(() => regionFor(pins), [pins]);
  // The map opens on the first page of places. Later pages move it to fit them all, until the owner moves it themself.
  const ownerMovedMap = useRef(false);
  const centerOnMe = useCenterOnMe((region: MapRegion) => {
    ownerMovedMap.current = true;
    mapRef.current?.animateToRegion(region, 400);
  });
  const regionShown = useRef<MapRegion | null>(null);
  useEffect(() => {
    if (initialRegion === null) return;
    // The first region is the one the map opens on; only a later one (more places arrived) moves it.
    if (regionShown.current !== null && !ownerMovedMap.current) mapRef.current?.animateToRegion(initialRegion, 0);
    regionShown.current = initialRegion;
  }, [initialRegion]);
  const mapHeight = Math.round(height * MAP_HEIGHT_SHARE);

  if (places.isLoading) {
    return (
      <LoadingRegion label={MAP_COPY.loading}>
        <Skeleton style={{ height: mapHeight, borderRadius: radius.md }} />
      </LoadingRegion>
    );
  }
  if (places.isError && places.items.length === 0) {
    return <SectionError message={MAP_COPY.loadFailed} onRetry={() => places.refetch()} retryLabel={MAP_COPY.retry} retryingLabel={MAP_COPY.retrying} />;
  }
  if (initialRegion === null) {
    return (
      <View style={{ gap: spacing.sm }}>
        <EmptyState body={MAP_COPY.emptyBody} heading={MAP_COPY.emptyHeading} />
        {unmapped > 0 ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MAP_COPY.unmapped(unmapped)}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ height: mapHeight, borderRadius: radius.md, overflow: "hidden" }}>
        <MapView accessibilityLabel={MAP_COPY.mapLabel} initialRegion={initialRegion} onPanDrag={() => { ownerMovedMap.current = true; }} ref={mapRef} style={{ flex: 1 }} testID={TEST_IDS.placesMap}>
          {pins.map((pin) => (
            <Marker
              coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
              key={pin.id}
              onPress={() => router.push(`/place/${pin.id}`)}
              pinColor={pinColorOf(pin.listState, colors)}
              testID={TEST_IDS.placePin(pin.id)}
              title={pin.name}
            />
          ))}
        </MapView>
      </View>
      <LoadingButton isLoading={centerOnMe.isCentering} loadingText={MAP_COPY.centering} onPress={centerOnMe.center} testID={TEST_IDS.centerOnMe} variant="secondary">
        {MAP_COPY.centerOnMe}
      </LoadingButton>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MAP_COPY.legend}</Text>
      {unmapped > 0 ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MAP_COPY.unmapped(unmapped)}</Text> : null}
      {places.isLoadingMore ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MAP_COPY.loadingMore}</Text> : null}
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MAP_COPY.attribution}</Text>
    </View>
  );
}
