import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import type { PackageFilters } from "../types/PackageFilters";
import type { PackageRouteParams } from "../types/PackageRouteParams";
import { parsePackageParams, toPackageParams } from "../utils/packageFilters";

interface PackageFiltersState {
  filters: PackageFilters;
  setFilters: (filters: PackageFilters) => void;
}

/** The package list's filters, held in the screen's address params so they survive going to a package and back. */
export function usePackageFilters(): PackageFiltersState {
  const router = useRouter();
  const { game, map, side } = useLocalSearchParams<Partial<Record<keyof PackageRouteParams, string | string[]>>>();
  const filters = useMemo(() => parsePackageParams({ game, map, side }), [game, map, side]);
  return { filters, setFilters: (next) => router.setParams(toPackageParams(next)) };
}
