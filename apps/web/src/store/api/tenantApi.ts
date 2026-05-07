import { baseApi } from "./baseApi";
import type { Tenant, TenantSettings, AnalyticsSummary } from "@/types";

export const tenantApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTenant: builder.query<{ tenant: Tenant }, string>({
      query: (id) => `/api/tenants/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Tenant", id }],
    }),

    updateTenant: builder.mutation<
      { tenant: Tenant },
      {
        id: string;
        name?: string;
        logoUrl?: string | null;
        primaryColor?: string;
        secondaryColor?: string;
        customDomain?: string | null;
      }
    >({
      query: ({ id, ...body }) => ({ url: `/api/tenants/${id}`, method: "PATCH", body }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Tenant", id }],
    }),

    updateTenantSettings: builder.mutation<
      { settings: TenantSettings },
      { id: string } & Partial<TenantSettings>
    >({
      query: ({ id, ...body }) => ({ url: `/api/tenants/${id}/settings`, method: "PATCH", body }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Tenant", id }],
    }),

    getTenantAnalytics: builder.query<AnalyticsSummary, string>({
      query: (id) => `/api/tenants/${id}/analytics`,
      providesTags: (_result, _error, id) => [{ type: "Analytics", id }],
    }),

    initiateStripeConnect: builder.mutation<{ url: string }, string>({
      query: (id) => ({
        url: `/api/tenants/${id}/stripe/connect`,
        method: "POST",
      }),
    }),
  }),
});

export const {
  useGetTenantQuery,
  useUpdateTenantMutation,
  useUpdateTenantSettingsMutation,
  useGetTenantAnalyticsQuery,
  useInitiateStripeConnectMutation,
} = tenantApi;
