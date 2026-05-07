import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { baseApi } from "./api/baseApi";
import authReducer from "./slices/authSlice";
import tenantReducer from "./slices/tenantSlice";
import bookingFlowReducer from "./slices/bookingFlowSlice";
import uiReducer from "./slices/uiSlice";

// Import all injected endpoints so they're registered
import "./api/authApi";
import "./api/bookingsApi";
import "./api/servicesApi";
import "./api/staffApi";
import "./api/availabilityApi";
import "./api/paymentsApi";
import "./api/tenantApi";
import "./api/analyticsApi";

export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
    auth: authReducer,
    tenant: tenantReducer,
    bookingFlow: bookingFlowReducer,
    ui: uiReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(baseApi.middleware),
  devTools: process.env.NODE_ENV !== "production",
});

setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
