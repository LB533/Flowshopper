import { connection } from 'next/server';
import { z } from 'zod';
import { apiGet } from '@/lib/api/server';
import { StatusMessage } from '@/ui/status-message';

const healthSchema = z.object({ database: z.string() });

/** Shows whether the site server and its database answer. */
export async function BackendStatus() {
  // Read at every request, never at build time.
  await connection();
  const health = await apiGet('/health', healthSchema);

  if (!health.success) {
    return <StatusMessage tone="danger">Site server: {health.message}</StatusMessage>;
  }
  return <StatusMessage>Site server: ok, database: {health.data.database}</StatusMessage>;
}
