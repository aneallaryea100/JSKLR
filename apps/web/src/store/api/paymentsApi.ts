import { baseApi } from "./baseApi";
import type { Payment, PaginatedMeta } from "@/types";

interface ListPaymentsParams {
  page?: number;
  limit?: number;
  status?: string;
  from?: string;
  to?: string;
}

export const paymentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listPayments: builder.query<{ payments: Payment[]; meta: PaginatedMeta }, ListPaymentsParams>({
      query: (params) => ({ url: "/api/payments", params }),
      providesTags: (result) =>
        result
          ? [
              ...result.payments.map(({ id }) => ({ type: "Payment" as const, id })),
              { type: "Payment", id: "LIST" },
            ]
          : [{ type: "Payment", id: "LIST" }],
    }),

    refundBooking: builder.mutation<
      { refund: { id: string; amount: number; status: string } },
      { bookingId: string; amount?: number }
    >({
      query: ({ bookingId, amount }) => ({
        url: `/api/payments/refund/${bookingId}`,
        method: "POST",
        body: amount ? { amount } : {},
      }),
      invalidatesTags: [
        { type: "Payment", id: "LIST" },
        { type: "Booking", id: "LIST" },
      ],
    }),
  }),
});

export const { useListPaymentsQuery, useRefundBookingMutation } = paymentsApi;
