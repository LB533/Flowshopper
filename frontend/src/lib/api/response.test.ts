import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { parseApiResponse } from './response';

const productSchema = z.object({ id: z.string() });

describe('parseApiResponse', () => {
  it('returns the data of a success', () => {
    const body = { success: true, code: 200, data: { id: 'FS-0001' } };

    expect(parseApiResponse(body, productSchema)).toEqual(body);
  });

  it('returns a failure as it is, with its invalid fields', () => {
    const body = {
      success: false,
      code: 400,
      message: 'Invalid request',
      errors: [{ field: 'quantity', message: 'Too small' }],
    };

    expect(parseApiResponse(body, productSchema)).toEqual(body);
  });

  it('turns data that does not match the schema into a failure', () => {
    const body = { success: true, code: 200, data: { name: 'no id' } };

    expect(parseApiResponse(body, productSchema)).toMatchObject({ success: false, code: 0 });
  });

  it('turns a body in another format into a failure', () => {
    expect(parseApiResponse('<html>', productSchema)).toMatchObject({ success: false, code: 0 });
  });
});
