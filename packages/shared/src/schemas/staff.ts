import { z } from "zod";

export const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  bio: z.string().max(500).optional(),
  serviceIds: z.array(z.string()).optional(),
});

export const availabilitySchema = z.array(
  z.object({
    dayOfWeek: z.enum([
      "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY",
      "FRIDAY", "SATURDAY", "SUNDAY",
    ]),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    isActive: z.boolean().default(true),
  })
);

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type AvailabilityInput = z.infer<typeof availabilitySchema>;
