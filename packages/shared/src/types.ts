export type Role = "SUPER_ADMIN" | "ADMIN" | "STAFF" | "CUSTOMER";
export type Plan = "FREE" | "BASIC" | "PRO";
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
export type DayOfWeek =
  | "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY"
  | "FRIDAY" | "SATURDAY" | "SUNDAY";

export interface ApiError {
  error: string;
  statusCode?: number;
  issues?: Record<string, string[]>;
}
