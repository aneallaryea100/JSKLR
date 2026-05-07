export type Role = "SUPER_ADMIN" | "ADMIN" | "STAFF" | "CUSTOMER";
export type Plan = "FREE" | "BASIC" | "PRO";
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
export type DayOfWeek = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  tenantId: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface TenantSettings {
  id: string;
  tenantId: string;
  currency: string;
  timezone: string;
  depositPercentage: number;
  depositFixed?: number | null;
  cancellationPolicy: string;
  bufferTime: number;
  emailNotifications: boolean;
  smsNotifications: boolean;
  requireDeposit: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  customDomain?: string | null;
  logoUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  plan: Plan;
  isActive: boolean;
  stripeAccountId?: string | null;
  stripeOnboarded: boolean;
  settings?: TenantSettings | null;
}

export interface Service {
  id: string;
  tenantId: string;
  name: string;
  description?: string | null;
  duration: number;
  price: number;
  depositAmount?: number | null;
  imageUrl?: string | null;
  isActive: boolean;
  staffServices?: StaffService[];
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface Availability {
  id: string;
  staffId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface StaffService {
  id: string;
  staffId: string;
  serviceId: string;
  service?: Service;
  staff?: Staff;
}

export interface Staff {
  id: string;
  tenantId: string;
  userId: string;
  bio?: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  user: StaffUser;
  staffServices?: StaffService[];
  availability?: Availability[];
}

export interface TimeSlot {
  start: string;
  end: string;
  staffId: string;
  staffName: string;
  available: boolean;
}

export interface Booking {
  id: string;
  tenantId: string;
  serviceId: string;
  staffId: string;
  customerId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string | null;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  totalAmount: number;
  depositAmount: number;
  stripePaymentId?: string | null;
  service?: Service;
  staff?: Staff;
  payments?: Payment[];
}

export interface Payment {
  id: string;
  tenantId: string;
  bookingId: string;
  stripePaymentIntentId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  isDeposit: boolean;
  refundedAmount?: number | null;
  createdAt: string;
  booking?: Booking;
}

export interface PaginatedMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AnalyticsSummary {
  bookings: { today: number; week: number; month: number };
  revenue: { today: number; week: number; month: number };
  upcomingBookings: Booking[];
  recentPayments: Payment[];
}
