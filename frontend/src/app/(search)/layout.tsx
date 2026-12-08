import { IslandPageShell } from '@/features/island/island-page-shell';

// Layout of the search page (#108): the island's look, like the cart.
export default function SearchLayout({ children }: LayoutProps<'/'>) {
  return <IslandPageShell currentPage="search">{children}</IslandPageShell>;
}
