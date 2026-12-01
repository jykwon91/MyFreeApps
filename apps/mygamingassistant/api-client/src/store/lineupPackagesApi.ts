/**
 * RTK Query slice for LineupPackage CRUD.
 *
 * Tags:
 *   LineupPackage     — individual package by id
 *   LineupPackageList — list queries (invalidated by create/patch/delete)
 */
import { baseApi } from "@platform/core/store/baseApi";
import type {
  LineupPackage,
  LineupPackageCreate,
  LineupPackagePatch,
  PinAllResponse,
} from "../types/game";

const lineupPackagesBaseApi = baseApi.enhanceEndpoints({
  addTagTypes: ["LineupPackage", "LineupPackageList"],
});

export const lineupPackagesApi = lineupPackagesBaseApi.injectEndpoints({
  endpoints: (build) => ({
    getLineupPackages: build.query<
      LineupPackage[],
      { game_id?: string; map_id?: string; side?: string }
    >({
      query: (params) => ({
        url: "/lineup-packages",
        method: "GET",
        params: {
          game_id: params.game_id || undefined,
          map_id: params.map_id || undefined,
          side: params.side || undefined,
        },
      }),
      providesTags: ["LineupPackageList"],
    }),

    getLineupPackage: build.query<LineupPackage, string>({
      query: (id) => ({ url: `/lineup-packages/${id}`, method: "GET" }),
      providesTags: (_result, _err, id) => [{ type: "LineupPackage", id }],
    }),

    createLineupPackage: build.mutation<LineupPackage, LineupPackageCreate>({
      query: (payload) => ({
        url: "/lineup-packages",
        method: "POST",
        data: payload,
      }),
      invalidatesTags: ["LineupPackageList"],
    }),

    patchLineupPackage: build.mutation<
      LineupPackage,
      { id: string; patch: LineupPackagePatch }
    >({
      query: ({ id, patch }) => ({
        url: `/lineup-packages/${id}`,
        method: "PATCH",
        data: patch,
      }),
      invalidatesTags: (_result, _err, { id }) => [
        { type: "LineupPackage", id },
        "LineupPackageList",
      ],
    }),

    deleteLineupPackage: build.mutation<void, string>({
      query: (id) => ({ url: `/lineup-packages/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, _err, id) => [
        { type: "LineupPackage", id },
        "LineupPackageList",
      ],
    }),

    pinAllLineupPackage: build.mutation<PinAllResponse, string>({
      query: (id) => ({ url: `/lineup-packages/${id}/pin`, method: "POST" }),
      // Does not invalidate — no server state changed
    }),
  }),
});

export const {
  useGetLineupPackagesQuery,
  useGetLineupPackageQuery,
  useCreateLineupPackageMutation,
  usePatchLineupPackageMutation,
  useDeleteLineupPackageMutation,
  usePinAllLineupPackageMutation,
} = lineupPackagesApi;
