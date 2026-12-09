import { AccountStatus } from '@/features/auth/account-status';
import { CartStatus } from '@/features/cart/cart-status';
import { IslandExperience } from '@/features/island/island-experience';
import { DontForget } from '@/features/recommendations/dont-forget';

// The island and its places share this layout, so the camera and the open place survive the
// navigation between `/` and `/place/<slug>` (Back leaves a place without reloading the island).
// The page of a place renders its products on the server; the island shows them in the place.
// The account button is read on the server too, then shown in the island bar. The cart is read
// on the server for every counter (CartStatus, outside the bar: the bar hides inside a place).
// "Don't forget…" (#39) is read on the server and shown over the island only.
export default function IslandLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <IslandExperience account={<AccountStatus look="menu" />} extras={<DontForget />}>
        {children}
      </IslandExperience>
      <CartStatus />
    </>
  );
}
