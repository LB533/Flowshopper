import { connection } from "next/server";

type Health = { status: string; database: string };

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
  return (
    <p role="status">
      Site server: {health.status}, database: {health.database}
    </p>
  );
}
