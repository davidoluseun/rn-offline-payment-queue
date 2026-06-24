import { z } from "zod";

export const TransferSchema = z.object({
  amount: z.number().positive("Amount must be greater than zero"),

  accountNumber: z
    .string()
    .regex(/^\d{10}$/, "Account number must be exactly 10 digits"),

  narration: z.string().trim().optional(),
});

export type TransferInput = z.infer<typeof TransferSchema>;
