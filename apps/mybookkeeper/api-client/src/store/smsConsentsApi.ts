import { baseApi } from "@platform/core/store/baseApi";
import { turnstileHeaders } from "@platform/core/auth/turnstileHeaders";
import type { SmsConsent } from "../types/sms/sms-consent";
import type { SmsConsentAccess } from "../types/sms/sms-consent-access";
import type { SmsSignupArgs } from "../types/sms/sms-signup-args";
import type { SmsSignupResponse } from "../types/sms/sms-signup-response";

/**
 * Text sign-ups. The public page posts one; only the account that sends
 * MyBookkeeper's texts can list them (anyone else gets a 403).
 */
const smsConsentsApi = baseApi.enhanceEndpoints({
  addTagTypes: ["SmsConsent"],
}).injectEndpoints({
  endpoints: (builder) => ({
    submitSmsSignup: builder.mutation<SmsSignupResponse, SmsSignupArgs>({
      query: ({ body, turnstileToken }) => ({
        url: "/sms-consents/public",
        method: "POST",
        data: body,
        headers: turnstileHeaders(turnstileToken),
      }),
      invalidatesTags: [{ type: "SmsConsent", id: "LIST" }],
    }),

    getSmsConsentAccess: builder.query<SmsConsentAccess, void>({
      query: () => ({ url: "/sms-consents/access" }),
    }),

    getSmsConsents: builder.query<SmsConsent[], void>({
      query: () => ({ url: "/sms-consents" }),
      providesTags: [{ type: "SmsConsent", id: "LIST" }],
    }),
  }),
});

export const {
  useSubmitSmsSignupMutation,
  useGetSmsConsentAccessQuery,
  useGetSmsConsentsQuery,
} = smsConsentsApi;
