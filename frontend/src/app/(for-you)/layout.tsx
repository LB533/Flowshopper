import { IslandPageShell } from '@/features/island/island-page-shell';

// Layout of the suggestions page (#39): the island's look, like the cart and the search.
export default function ForYouLayout({ children }: LayoutProps<'/'>) {
  return <IslandPageShell currentPage="for-you">{children}</IslandPageShell>;
}
