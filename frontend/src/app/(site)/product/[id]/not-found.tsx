import Link from 'next/link';

// A product that does not exist, or no longer (removed from the catalog).
export default function ProductNotFound() {
  return (
    <>
      <h1 className="text-3xl font-bold">Product not found</h1>
      <p>This product does not exist or is no longer sold.</p>
      <Link
        href="/"
        className="flex min-h-target items-center self-start underline underline-offset-4"
      >
        Back to the island
      </Link>
    </>
  );
}
