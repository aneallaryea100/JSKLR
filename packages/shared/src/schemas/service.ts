import { z } from "zod";

export const createServiceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  duration: z.number().int().min(5).max(480),
  price: z.number().min(0),
  depositAmount: z.number().min(0).optional().nullable(),
  staffIds: z.array(z.string()).optional(),
});

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
