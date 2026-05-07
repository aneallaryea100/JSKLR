import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Service, Staff, TimeSlot } from "@/types";

interface CustomerDetails {
  name: string;
  email: string;
  phone: string;
  notes: string;
}

interface BookingFlowState {
  selectedService: Service | null;
  selectedStaff: Staff | null;
  selectedDate: string | null;
  selectedSlot: TimeSlot | null;
  customerDetails: CustomerDetails | null;
  payDeposit: boolean;
  step: 1 | 2 | 3 | 4 | 5 | 6;
  isLoading: boolean;
  error: string | null;
  bookingId: string | null;
  clientSecret: string | null;
  stripeAccount: string | null;
}

const initialState: BookingFlowState = {
  selectedService: null,
  selectedStaff: null,
  selectedDate: null,
  selectedSlot: null,
  customerDetails: null,
  payDeposit: false,
  step: 1,
  isLoading: false,
  error: null,
  bookingId: null,
  clientSecret: null,
  stripeAccount: null,
};

const bookingFlowSlice = createSlice({
  name: "bookingFlow",
  initialState,
  reducers: {
    selectService(state, action: PayloadAction<Service>) {
      state.selectedService = action.payload;
      state.selectedStaff = null;
      state.selectedDate = null;
      state.selectedSlot = null;
      state.step = 2;
    },
    selectStaff(state, action: PayloadAction<Staff | null>) {
      state.selectedStaff = action.payload;
      state.step = 3;
    },
    selectDate(state, action: PayloadAction<string>) {
      state.selectedDate = action.payload;
      state.selectedSlot = null;
    },
    selectSlot(state, action: PayloadAction<TimeSlot>) {
      state.selectedSlot = action.payload;
      state.step = 4;
    },
    // Step 4 → 5: save details, show payment choice
    setCustomerDetails(state, action: PayloadAction<CustomerDetails>) {
      state.customerDetails = action.payload;
      state.step = 5;
      state.error = null;
    },
    // Step 5: user chose deposit or full payment
    setPayDeposit(state, action: PayloadAction<boolean>) {
      state.payDeposit = action.payload;
    },
    setStep(state, action: PayloadAction<1 | 2 | 3 | 4 | 5 | 6>) {
      state.step = action.payload;
    },
    setBookingLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setBookingError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
      state.isLoading = false;
    },
    setBookingCreated(
      state,
      action: PayloadAction<{ bookingId: string; clientSecret: string; stripeAccount: string }>
    ) {
      state.bookingId = action.payload.bookingId;
      state.clientSecret = action.payload.clientSecret;
      state.stripeAccount = action.payload.stripeAccount;
      state.step = 6;
      state.isLoading = false;
    },
    resetBookingFlow() {
      return initialState;
    },
  },
});

export const {
  selectService,
  selectStaff,
  selectDate,
  selectSlot,
  setCustomerDetails,
  setPayDeposit,
  setStep,
  setBookingLoading,
  setBookingError,
  setBookingCreated,
  resetBookingFlow,
} = bookingFlowSlice.actions;

export default bookingFlowSlice.reducer;
