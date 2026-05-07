import { baseApi } from "./baseApi";
import type { Booking, PaginatedMeta } from "@/types";

interface ListBookingsParams {
  page?: number;
  limit?: number;
  status?: string;
  staffId?: string;
  serviceId?: string;
  from?: string;
  to?: string;
}

interface CreateBookingInput {
  serviceId: string;
  staffId: string;
  startTime: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
  payDeposit?: boolean;
}

interface CreateManualBookingInput {
  serviceId: string;
  staffId: string;
  startTime: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
}

export const bookingsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listBookings: builder.query<{ bookings: Booking[]; meta: PaginatedMeta }, ListBookingsParams>({
      query: (params) => ({ url: "/api/bookings", params }),
      providesTags: (result) =>
        result
          ? [
              ...result.bookings.map(({ id }) => ({ type: "Booking" as const, id })),
              { type: "Booking", id: "LIST" },
            ]
          : [{ type: "Booking", id: "LIST" }],
    }),

    getBooking: builder.query<{ booking: Booking }, string>({
      query: (id) => `/api/bookings/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Booking", id }],
    }),

    createBooking: builder.mutation<
      { booking: Booking; clientSecret: string; publishableKey: string; stripeAccount: string },
      CreateBookingInput
    >({
      query: (body) => ({ url: "/api/bookings", method: "POST", body }),
      invalidatesTags: [{ type: "Booking", id: "LIST" }],
    }),

    updateBookingStatus: builder.mutation<
      { booking: Booking },
      { id: string; status: string }
    >({
      query: ({ id, status }) => ({
        url: `/api/bookings/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Booking", id },
        { type: "Booking", id: "LIST" },
      ],
    }),

    cancelBooking: builder.mutation<void, string>({
      query: (id) => ({ url: `/api/bookings/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Booking", id: "LIST" }],
    }),

    createManualBooking: builder.mutation<{ booking: Booking }, CreateManualBookingInput>({
      query: (body) => ({ url: "/api/bookings/manual", method: "POST", body }),
      invalidatesTags: [{ type: "Booking", id: "LIST" }],
    }),
  }),
});

export const {
  useListBookingsQuery,
  useGetBookingQuery,
  useCreateBookingMutation,
  useUpdateBookingStatusMutation,
  useCancelBookingMutation,
  useCreateManualBookingMutation,
} = bookingsApi;
