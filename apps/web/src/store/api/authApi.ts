import { baseApi } from "./baseApi";
import type { User, Tenant } from "@/types";

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  businessName: string;
  slug: string;
  plan?: "FREE" | "BASIC" | "PRO";
}

interface LoginInput {
  email: string;
  password: string;
}

interface AuthResponse {
  accessToken: string;
  user: User;
  tenant?: Tenant;
}

interface RefreshResponse {
  accessToken: string;
  user: User;
}

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    register: builder.mutation<AuthResponse, RegisterInput>({
      query: (body) => ({ url: "/api/auth/register", method: "POST", body }),
    }),

    login: builder.mutation<AuthResponse, LoginInput>({
      query: (body) => ({ url: "/api/auth/login", method: "POST", body }),
    }),

    logout: builder.mutation<{ message: string }, void>({
      query: () => ({ url: "/api/auth/logout", method: "POST" }),
    }),

    refreshToken: builder.mutation<RefreshResponse, void>({
      query: () => ({ url: "/api/auth/refresh", method: "POST" }),
    }),

    getMe: builder.query<{ user: User }, void>({
      query: () => ({ url: "/api/auth/me" }),
      providesTags: ["Tenant"],
    }),
  }),
});

export const {
  useRegisterMutation,
  useLoginMutation,
  useLogoutMutation,
  useRefreshTokenMutation,
  useGetMeQuery,
} = authApi;
