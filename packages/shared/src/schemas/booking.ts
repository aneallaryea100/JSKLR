import { z } from "zod";

export const createBookingSchema = z.object({
  serviceId: z.string().min(1),
  staffId: z.string().min(1),
  startTime: z.string().datetime(),
  customerName: z.string().min(2).max(100),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(7).max(20),
  notes: z.string().max(1000).optional(),
  payDeposit: z.boolean().default(false),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
