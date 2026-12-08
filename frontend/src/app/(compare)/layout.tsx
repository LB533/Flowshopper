import { IslandPageShell } from '@/features/island/island-page-shell';

// Layout of the comparison (#30): the island's look, with the search in the round menu.
export default function CompareLayout({ children }: LayoutProps<'/'>) {
  return <IslandPageShell currentPage="product">{children}</IslandPageShell>;
}
