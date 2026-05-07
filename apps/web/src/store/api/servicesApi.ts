import { baseApi } from "./baseApi";
import type { Service } from "@/types";

interface CreateServiceInput {
  name: string;
  description?: string;
  duration: number;
  price: number;
  depositAmount?: number | null;
  imageUrl?: string | null;
  staffIds?: string[];
}

export const servicesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listServices: builder.query<{ services: Service[] }, void>({
      query: () => "/api/services",
      providesTags: (result) =>
        result
          ? [
              ...result.services.map(({ id }) => ({ type: "Service" as const, id })),
              { type: "Service", id: "LIST" },
            ]
          : [{ type: "Service", id: "LIST" }],
    }),

    getService: builder.query<{ service: Service }, string>({
      query: (id) => `/api/services/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Service", id }],
    }),

    createService: builder.mutation<{ service: Service }, CreateServiceInput>({
      query: (body) => ({ url: "/api/services", method: "POST", body }),
      invalidatesTags: [{ type: "Service", id: "LIST" }],
    }),

    updateService: builder.mutation<
      { service: Service },
      { id: string } & Partial<CreateServiceInput>
    >({
      query: ({ id, ...body }) => ({ url: `/api/services/${id}`, method: "PATCH", body }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Service", id },
        { type: "Service", id: "LIST" },
      ],
    }),

    deleteService: builder.mutation<void, string>({
      query: (id) => ({ url: `/api/services/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Service", id: "LIST" }],
    }),
  }),
});

export const {
  useListServicesQuery,
  useGetServiceQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useDeleteServiceMutation,
} = servicesApi;
