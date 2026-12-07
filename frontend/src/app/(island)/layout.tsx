import { IslandExperience } from '@/features/island/island-experience';

// The island and its places share this layout, so the camera and the open place survive the
// navigation between `/` and `/place/<slug>` (Back leaves a place without reloading the island).
export default function IslandLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <IslandExperience />
      {children}
    </>
  );
}
