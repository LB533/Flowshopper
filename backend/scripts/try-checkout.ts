// Development only: opens a Stripe test checkout for a villager of the seed, without the cart
// (#30 is not done yet). See README.md § Launch > Payment webhooks.
import { prisma } from '../src/lib/db.js';
import { createCheckout } from '../src/modules/payment/checkout.service.js';

async function main(): Promise<void> {
  const villager = await prisma.villager.findFirst({ orderBy: { id: 'asc' } });
  const products = await prisma.product.findMany({
    where: { active: true, stock: { quantity: { gt: 0 } } },
    orderBy: { id: 'asc' },
    take: 2,
  });
  if (!villager || products.length === 0) {
    throw new Error('The database is empty: run npm run db:seed first.');
  }
  const { orderId, checkoutUrl } = await createCheckout(
    villager.id,
    products.map((p) => ({ productId: p.id, quantity: 1 })),
  );
  console.log(`Order ${orderId} is PENDING. Pay it at:\n  ${checkoutUrl}`);
  console.log('Test card: 4242 4242 4242 4242, any future date, any CVC.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
