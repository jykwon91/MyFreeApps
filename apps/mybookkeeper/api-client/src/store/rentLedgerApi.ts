import { baseApi } from "@platform/core/store/baseApi";
import type { RentLedgerArgs } from "../types/rent/rent-ledger-args";
import type { RentScheduleUpdateArgs } from "../types/rent/rent-schedule-update-args";
import type { RentChargeCreateRequest } from "../types/rent/rent-charge-create-request";
import type { RentKeepOverpaymentArgs } from "../types/rent/rent-keep-overpayment-args";
import type { RentKeepOverpaymentRequest } from "../types/rent/rent-keep-overpayment-request";
import type { RentLedgerResponse } from "../types/rent/rent-ledger-response";
import type { RentSchedule } from "../types/rent/rent-schedule";
import type { RentScheduleCreateRequest } from "../types/rent/rent-schedule-create-request";
import type { RentScheduleUpdateRequest } from "../types/rent/rent-schedule-update-request";
import { localToday } from "@platform/core/utils/localToday";

/**
 * RTK Query slice for the tenant rent ledger.
 *
 * Every mutation invalidates the whole ledger for the tenant rather than
 * patching a row: a charge waiver or a shortened tenancy re-runs FIFO
 * allocation across every period, so any single row's derived `allocated`,
 * `remaining` and `status` can change without that row itself being touched.
 * The tag is keyed on the applicant because that is the only id the caller
 * always has — a schedule mutation carries `applicantId` alongside the
 * schedule id purely so the right ledger gets invalidated.
 */

/**
 * A kept-overpayment write reloads the payments list as well as the ledger, and
 * does so when it is refused too: a refusal usually means the payment itself was
 * changed elsewhere, so its amount and the totals on screen are out of date.
 */
function overpaymentWriteTags(applicantId: string) {
  return [
    { type: "RentLedger" as const, id: applicantId },
    { type: "Transaction" as const, id: "LIST" },
  ];
}

const rentLedgerApi = baseApi.enhanceEndpoints({
  addTagTypes: ["RentLedger", "Transaction"],
}).injectEndpoints({
  endpoints: (builder) => ({
    getRentLedger: builder.query<RentLedgerResponse, RentLedgerArgs>({
      query: ({ applicantId, asOf }) => ({
        url: `/rent-ledger/tenants/${applicantId}`,
        params: { as_of: asOf ?? localToday() },
      }),
      // Payments are transactions, so changing one changes what's owed.
      providesTags: (_r, _e, { applicantId }) => [
        { type: "RentLedger" as const, id: applicantId },
        { type: "Transaction" as const, id: "LIST" },
      ],
    }),

    createRentSchedule: builder.mutation<RentSchedule, Omit<RentScheduleCreateRequest, "today">>({
      query: (args) => {
        const data: RentScheduleCreateRequest = { ...args, today: localToday() };
        return { url: "/rent-ledger/schedules", method: "POST", data };
      },
      invalidatesTags: (_r, _e, { applicant_id }) => [
        { type: "RentLedger" as const, id: applicant_id },
      ],
    }),

    updateRentSchedule: builder.mutation<
      RentSchedule,
      RentScheduleUpdateArgs & { applicantId: string }
    >({
      query: ({ scheduleId, applicantId: _applicantId, ...fields }) => {
        const data: RentScheduleUpdateRequest = { ...fields, today: localToday() };
        return { url: `/rent-ledger/schedules/${scheduleId}`, method: "PATCH", data };
      },
      invalidatesTags: (_r, _e, { applicantId }) => [
        { type: "RentLedger" as const, id: applicantId },
      ],
    }),

    deleteRentSchedule: builder.mutation<
      void,
      { scheduleId: string; applicantId: string }
    >({
      query: ({ scheduleId }) => ({
        url: `/rent-ledger/schedules/${scheduleId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { applicantId }) => [
        { type: "RentLedger" as const, id: applicantId },
      ],
    }),

    createRentCharge: builder.mutation<{ id: string }, RentChargeCreateRequest>({
      query: (data) => ({ url: "/rent-ledger/charges", method: "POST", data }),
      invalidatesTags: (_r, _e, { applicant_id }) => [
        { type: "RentLedger" as const, id: applicant_id },
      ],
    }),

    waiveRentCharge: builder.mutation<
      void,
      { chargeId: string; applicantId: string; reason: string }
    >({
      query: ({ chargeId, reason }) => ({
        url: `/rent-ledger/charges/${chargeId}/waive`,
        method: "POST",
        data: { reason },
      }),
      invalidatesTags: (_r, _e, { applicantId }) => [
        { type: "RentLedger" as const, id: applicantId },
      ],
    }),

    unwaiveRentCharge: builder.mutation<
      void,
      { chargeId: string; applicantId: string }
    >({
      query: ({ chargeId }) => ({
        url: `/rent-ledger/charges/${chargeId}/waive`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { applicantId }) => [
        { type: "RentLedger" as const, id: applicantId },
      ],
    }),

    keepRentOverpayment: builder.mutation<void, RentKeepOverpaymentArgs>({
      query: ({ transactionId, keptAmount }) => {
        const data: RentKeepOverpaymentRequest = {
          as_of: localToday(),
          kept_amount: keptAmount,
        };
        return {
          url: `/rent-ledger/payments/${transactionId}/keep-overpayment`,
          method: "POST",
          data,
        };
      },
      invalidatesTags: (_r, _e, { applicantId }) => overpaymentWriteTags(applicantId),
    }),

    countRentOverpaymentTowardLaterRent: builder.mutation<
      void,
      { transactionId: string; applicantId: string }
    >({
      query: ({ transactionId }) => ({
        url: `/rent-ledger/payments/${transactionId}/keep-overpayment`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { applicantId }) => overpaymentWriteTags(applicantId),
    }),

    deleteRentCharge: builder.mutation<
      void,
      { chargeId: string; applicantId: string }
    >({
      query: ({ chargeId }) => ({
        url: `/rent-ledger/charges/${chargeId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { applicantId }) => [
        { type: "RentLedger" as const, id: applicantId },
      ],
    }),
  }),
});

export const {
  useGetRentLedgerQuery,
  useCreateRentScheduleMutation,
  useUpdateRentScheduleMutation,
  useDeleteRentScheduleMutation,
  useCreateRentChargeMutation,
  useWaiveRentChargeMutation,
  useUnwaiveRentChargeMutation,
  useDeleteRentChargeMutation,
  useKeepRentOverpaymentMutation,
  useCountRentOverpaymentTowardLaterRentMutation,
} = rentLedgerApi;
