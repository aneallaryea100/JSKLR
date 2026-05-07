import { baseApi } from "./baseApi";

interface PlatformAnalytics {
  tenants: { total: number; active: number; inactive: number };
  bookings: { total: number; thisMonth: number };
  revenue: { total: number; thisMonth: number };
  planBreakdown: Record<string, number>;
}

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPlatformAnalytics: builder.query<PlatformAnalytics, void>({
      query: () => "/api/admin/analytics",
      providesTags: [{ type: "Analytics", id: "platform" }],
    }),
  }),
});

export const { useGetPlatformAnalyticsQuery } = analyticsApi;
