import { z } from 'zod';

// Format of every site server response (backend/CODING.md § 5).

export type ApiSuccess<T> = { success: true; code: number; data: T };

export type ApiFailure = {
  success: false;
  code: number;
  message: string;
  errors?: { field: string; message: string }[];
};

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/** `code` of a failure that never reached the site server (network error, timeout). */
export const UNREACHABLE_CODE = 0;

const failureSchema = z.object({
  success: z.literal(false),
  code: z.number(),
  message: z.string(),
  errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});

/** Checks a response body against the format, and its `data` against `dataSchema`. */
export function parseApiResponse<T>(body: unknown, dataSchema: z.ZodType<T>): ApiResult<T> {
  const success = z
    .object({ success: z.literal(true), code: z.number(), data: dataSchema })
    .safeParse(body);
  if (success.success) return success.data;

  const failure = failureSchema.safeParse(body);
  if (failure.success) return failure.data;

  return { success: false, code: UNREACHABLE_CODE, message: 'Unexpected answer from the server' };
}
