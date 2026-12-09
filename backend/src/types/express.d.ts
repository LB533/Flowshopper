import type { SessionAccount } from '../modules/auth/auth.service.js';

declare global {
  namespace Express {
    // Declaration merging needs an interface: Express declares `Locals` as one.
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface Locals {
      /** The logged-in account, set by `requireAuth` (src/middlewares/auth.ts). */
      account?: SessionAccount;
    }
  }
}
