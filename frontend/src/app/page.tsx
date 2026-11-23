import { Suspense } from "react";
import { BackendStatus } from "./backend-status";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold">Flowshopper</h1>
      <p className="text-lg">The online grocery store of Nook island.</p>
      <Suspense fallback={<p role="status">Site server: checking…</p>}>
        <BackendStatus />
      </Suspense>
    </main>
  );
}
