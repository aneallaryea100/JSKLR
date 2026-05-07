import { baseApi } from "./baseApi";
import type { Staff, Availability } from "@/types";

interface CreateStaffInput {
  name: string;
  email: string;
  password: string;
  bio?: string;
  serviceIds?: string[];
}

interface AvailabilityInput {
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export const staffApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listStaff: builder.query<{ staff: Staff[] }, void>({
      query: () => "/api/staff",
      providesTags: (result) =>
        result
          ? [
              ...result.staff.map(({ id }) => ({ type: "Staff" as const, id })),
              { type: "Staff", id: "LIST" },
            ]
          : [{ type: "Staff", id: "LIST" }],
    }),

    getStaff: builder.query<{ staff: Staff }, string>({
      query: (id) => `/api/staff/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Staff", id }],
    }),

    createStaff: builder.mutation<{ staff: Staff }, CreateStaffInput>({
      query: (body) => ({ url: "/api/staff", method: "POST", body }),
      invalidatesTags: [{ type: "Staff", id: "LIST" }],
    }),

    updateStaff: builder.mutation<
      { staff: Staff },
      { id: string; name?: string; bio?: string | null; isActive?: boolean; serviceIds?: string[] }
    >({
      query: ({ id, ...body }) => ({ url: `/api/staff/${id}`, method: "PATCH", body }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Staff", id },
        { type: "Staff", id: "LIST" },
      ],
    }),

    deleteStaff: builder.mutation<void, string>({
      query: (id) => ({ url: `/api/staff/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Staff", id: "LIST" }],
    }),

    getStaffAvailability: builder.query<{ availability: Availability[] }, string>({
      query: (id) => `/api/staff/${id}/availability`,
      providesTags: (_result, _error, id) => [{ type: "Availability", id }],
    }),

    updateStaffAvailability: builder.mutation<
      { availability: Availability[] },
      { id: string; availability: AvailabilityInput[] }
    >({
      query: ({ id, availability }) => ({
        url: `/api/staff/${id}/availability`,
        method: "PUT",
        body: availability,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Availability", id }],
    }),
  }),
});

export const {
  useListStaffQuery,
  useGetStaffQuery,
  useCreateStaffMutation,
  useUpdateStaffMutation,
  useDeleteStaffMutation,
  useGetStaffAvailabilityQuery,
  useUpdateStaffAvailabilityMutation,
} = staffApi;
