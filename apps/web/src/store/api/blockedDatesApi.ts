import { baseApi } from "./baseApi";

export interface BlockedDate {
  id: string;
  tenantId: string;
  staffId: string | null;
  date: string;
  reason: string | null;
}

interface ListParams {
  staffId?: string;
  from?: string;
  to?: string;
}

interface CreateParams {
  date: string;
  endDate?: string;
  staffId?: string | null;
  reason?: string | null;
}

const blockedDatesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listBlockedDates: builder.query<{ blockedDates: BlockedDate[] }, ListParams>({
      query: (params) => {
        const search = new URLSearchParams();
        if (params.staffId) search.set("staffId", params.staffId);
        if (params.from) search.set("from", params.from);
        if (params.to) search.set("to", params.to);
        const qs = search.toString();
        return `/api/blocked-dates${qs ? `?${qs}` : ""}`;
      },
      providesTags: ["Availability"],
    }),

    createBlockedDate: builder.mutation<{ blockedDates: BlockedDate[]; count: number }, CreateParams>({
      query: (body) => ({ url: "/api/blocked-dates", method: "POST", body }),
      invalidatesTags: ["Availability"],
    }),

    deleteBlockedDate: builder.mutation<void, string>({
      query: (id) => ({ url: `/api/blocked-dates/${id}`, method: "DELETE" }),
      invalidatesTags: ["Availability"],
    }),
  }),
});

export const {
  useListBlockedDatesQuery,
  useCreateBlockedDateMutation,
  useDeleteBlockedDateMutation,
} = blockedDatesApi;
