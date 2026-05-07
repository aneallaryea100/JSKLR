import { Queue } from "bullmq";
import { redis } from "../config/redis";

const connection = redis;

export const bookingConfirmationQueue = new Queue("booking-confirmation-email", { connection });
export const bookingReminderEmailQueue = new Queue("booking-reminder-email", { connection });
export const bookingReminderSmsQueue = new Queue("booking-reminder-sms", { connection });
export const cancelUnpaidBookingsQueue = new Queue("cancel-unpaid-bookings", { connection });
export const stripePayoutReportQueue = new Queue("stripe-payout-report", { connection });
