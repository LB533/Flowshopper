import { IslandPageShell } from '@/features/island/island-page-shell';

// Layout of the page of a product: the island's look, like the cart and the search.
export default function ProductLayout({ children }: LayoutProps<'/'>) {
  return <IslandPageShell currentPage="product">{children}</IslandPageShell>;
}
