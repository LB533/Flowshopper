import { z } from 'zod';

export const deleteMyDataSchema = z
  .object({
    confirmation: z.literal('DELETE_MY_DATA'),
  })
  .strict();
