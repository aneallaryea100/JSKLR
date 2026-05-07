import {
  bookingConfirmationQueue,
  bookingReminderEmailQueue,
  bookingReminderSmsQueue,
  cancelUnpaidBookingsQueue,
} from "../jobs/queues";

/**
 * Schedule jobs that fire when a booking is newly created (status = PENDING).
 * The cancel-unpaid job runs once after 15 minutes to clean up if payment never arrives.
 */
export async function scheduleNewBookingJobs(bookingId: string) {
  await cancelUnpaidBookingsQueue.add(
    "cancel-unpaid",
    { bookingId },
    { delay: 15 * 60 * 1000, jobId: `cancel-unpaid-${bookingId}` }
  );
}

/**
 * Schedule jobs that fire when a booking transitions to CONFIRMED.
 * - Sends an immediate confirmation email.
 * - Schedules a reminder email 24 hours before the appointment start time.
 *   If the appointment is less than 24 hours away the reminder fires immediately.
 */
export async function scheduleConfirmedBookingJobs(
  bookingId: string,
  startTime: Date
) {
  // Confirmation email — fire immediately
  await bookingConfirmationQueue.add(
    "send-confirmation",
    { bookingId },
    { jobId: `confirmation-${bookingId}` }
  );

  // Email reminder — 24 h before startTime (minimum: now + 1 minute)
  const emailReminderAt = startTime.getTime() - 24 * 60 * 60 * 1000;
  const emailDelay = Math.max(emailReminderAt - Date.now(), 60_000);

  await bookingReminderEmailQueue.add(
    "send-reminder",
    { bookingId },
    { delay: emailDelay, jobId: `reminder-email-${bookingId}` }
  );

  // SMS reminder — 2 h before startTime (minimum: now + 1 minute)
  const smsReminderAt = startTime.getTime() - 2 * 60 * 60 * 1000;
  const smsDelay = Math.max(smsReminderAt - Date.now(), 60_000);

  await bookingReminderSmsQueue.add(
    "send-sms-reminder",
    { bookingId },
    { delay: smsDelay, jobId: `reminder-sms-${bookingId}` }
  );
}
