import { DEFAULT_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { getPlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { patchCacheAfterSuccess } from "@platform/core/store/patchCacheAfterSuccess";
import type { CompleteOnboardingArgs } from "../types/tax-profile/CompleteOnboardingArgs";
import type { TaxProfile } from "../types/tax-profile/TaxProfile";

/** The open workspace's tax profile: any member may read it; only an owner or admin may finish onboarding. */
export const taxProfileApi = baseApi.enhanceEndpoints({ addTagTypes: ["TaxProfile"] }).injectEndpoints({
  endpoints: (build) => ({
    getTaxProfile: build.query<TaxProfile, void>({
      // Owners and admins see a skeleton until this answers or fails, and the web has no default
      // timeout, so a request that never answers must still fail and let them in.
      query: () => ({ url: "/tax-profile", method: "GET", timeout: DEFAULT_REQUEST_TIMEOUT_MS }),
      providesTags: ["TaxProfile"],
    }),
    completeOnboarding: build.mutation<TaxProfile, CompleteOnboardingArgs>({
      query: (data) => ({ url: "/tax-profile/complete-onboarding", method: "POST", data }),
      // The answer is the finished profile, so whatever sends people to onboarding lets them go at once,
      // rather than after the refetch the tag starts. Only while that workspace is still the open one: the
      // cache isn't keyed by workspace. A failure writes nothing; the caller reports it.
      async onQueryStarted(_data, { dispatch, queryFulfilled }) {
        await patchCacheAfterSuccess(queryFulfilled, (data) => {
          if (data.organization_id !== getPlatform().orgStore.get()) return;
          dispatch(taxProfileApi.util.upsertQueryData("getTaxProfile", undefined, data));
        });
      },
      invalidatesTags: ["TaxProfile"],
    }),
  }),
});

export const { useGetTaxProfileQuery, useCompleteOnboardingMutation } = taxProfileApi;
