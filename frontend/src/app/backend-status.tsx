import { connection } from "next/server";

// Format of every site server response (backend/CODING.md § Responses).
type Health =
  | { success: true; code: number; data: { database: string } }
  | { success: false; code: number; message: string };

async function getHealth(): Promise<Health | null> {
  // API_URL is read at request time, so one image works in every environment.
  const apiUrl = process.env.API_URL ?? "http://localhost:4000";
  try {
    const res = await fetch(`${apiUrl}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    return (await res.json()) as Health;
  } catch {
    return null;
  }
}

export async function BackendStatus() {
  await connection();
  const health = await getHealth();

  if (!health) {
    return <p role="status">Site server: unreachable</p>;
  }
  if (!health.success) {
    return <p role="status">Site server: error ({health.message})</p>;
  }
  return <p role="status">Site server: ok, database: {health.data.database}</p>;
}
