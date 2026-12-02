import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { PACKAGE_PARAM } from "../constants/packages";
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
  const params = useLocalSearchParams<Partial<Record<keyof PackageRouteParams, string | string[]>>>();
  const game = params[PACKAGE_PARAM.game];
  const map = params[PACKAGE_PARAM.map];
  const side = params[PACKAGE_PARAM.side];
  const filters = useMemo(() => parsePackageParams({ [PACKAGE_PARAM.game]: game, [PACKAGE_PARAM.map]: map, [PACKAGE_PARAM.side]: side }), [game, map, side]);
  return { filters, setFilters: (next) => router.setParams(toPackageParams(next)) };
}
