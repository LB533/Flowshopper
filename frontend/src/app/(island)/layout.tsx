import { IslandExperience } from '@/features/island/island-experience';

// The island and its places share this layout, so the camera and the open place survive the
// navigation between `/` and `/place/<slug>` (Back leaves a place without reloading the island).
// The page of a place renders its products on the server; the island shows them in the place.
export default function IslandLayout({ children }: LayoutProps<'/'>) {
  return <IslandExperience>{children}</IslandExperience>;
}
