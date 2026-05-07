import { baseApi } from "./baseApi";
import type { TimeSlot } from "@/types";

interface GetSlotsParams {
  serviceId: string;
  date: string;
  staffId?: string;
}

export const availabilityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAvailableSlots: builder.query<{ slots: TimeSlot[] }, GetSlotsParams>({
      query: (params) => ({ url: "/api/availability/slots", params }),
      providesTags: (_result, _error, { serviceId, date, staffId }) => [
        { type: "Availability", id: `${serviceId}-${date}-${staffId ?? "any"}` },
      ],
    }),
  }),
});

export const { useGetAvailableSlotsQuery } = availabilityApi;
