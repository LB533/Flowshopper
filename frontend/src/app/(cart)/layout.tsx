import { IslandPageShell } from '@/features/island/island-page-shell';

// Layout of the cart page (#107): the island's look (DECISIONS.md "Cart").
export default function CartLayout({ children }: LayoutProps<'/'>) {
  return <IslandPageShell currentPage="cart">{children}</IslandPageShell>;
}
