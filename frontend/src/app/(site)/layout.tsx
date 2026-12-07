// Layout of the plain pages of the store (everything but the island): a centred column.
export default function SiteLayout({ children }: LayoutProps<'/'>) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16"
    >
      {children}
    </main>
  );
}
