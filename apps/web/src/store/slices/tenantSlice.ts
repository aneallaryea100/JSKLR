import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Tenant } from "@/types";

interface TenantState {
  current: Tenant | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: TenantState = {
  current: null,
  isLoading: false,
  error: null,
};

const tenantSlice = createSlice({
  name: "tenant",
  initialState,
  reducers: {
    setCurrentTenant(state, action: PayloadAction<Tenant>) {
      state.current = action.payload;
      state.error = null;
    },
    setTenantLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setTenantError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
      state.isLoading = false;
    },
    clearTenant(state) {
      state.current = null;
      state.isLoading = false;
      state.error = null;
    },
    updateTenantField<K extends keyof Tenant>(
      state: TenantState,
      action: PayloadAction<{ key: K; value: Tenant[K] }>
    ) {
      if (state.current) {
        (state.current as any)[action.payload.key] = action.payload.value;
      }
    },
  },
});

export const { setCurrentTenant, setTenantLoading, setTenantError, clearTenant, updateTenantField } =
  tenantSlice.actions;

export default tenantSlice.reducer;
