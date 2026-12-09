// Layout of the back-office (#45, #46): the staff's own pages, without the store's cart, menu or
// island. One wide column, for the tables.
export default function BackofficeLayout({ children }: LayoutProps<'/'>) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8"
    >
      {children}
    </main>
  );
}
