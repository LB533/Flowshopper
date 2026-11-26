// Entry point of `prisma db seed` (see prisma.config.ts). The logic lives in src/seed/.
import { resolve } from 'node:path';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/db.js';
import { formatReport, runSeed } from '../src/seed/run.js';

async function main(): Promise<void> {
  const started = Date.now();
  const report = await runSeed(prisma, {
    dataDir: resolve(env.SEED_DATA_DIR),
    pseudonymSecret: env.PSEUDONYM_SECRET,
    defaultStock: env.SEED_INITIAL_STOCK,
    demoPassword: env.SEED_DEMO_PASSWORD,
  });
  console.log(formatReport(report));
  console.log(`  done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
