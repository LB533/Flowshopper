import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PlaceProducts } from '@/features/catalog/place-products';
import { PLACES, findPlace, placePath } from '@/features/island/places';
import { StatusMessage } from '@/ui/status-message';

// Every place is known at build time: the pages are prerendered, their products are read at each
// request (below). Any other slug is a 404.
export function generateStaticParams() {
  return PLACES.map((place) => ({ slug: place.slug }));
}

export async function generateMetadata({ params }: PageProps<'/place/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  return { title: findPlace(slug)?.name };
}

// A place of the island: the shared layout shows its interior from the URL, and puts these
// products in its panel. They load while the camera goes in.
export default async function PlacePage({ params, searchParams }: PageProps<'/place/[slug]'>) {
  const { slug } = await params;
  const place = findPlace(slug);
  if (!place) notFound();
  if (!place.isShop) return null;

  return (
    <Suspense fallback={<StatusMessage surface="light">Loading the products…</StatusMessage>}>
      <PlaceProducts
        categoryIds={place.categoryIds}
        path={placePath(place.slug)}
        searchParams={searchParams}
      />
    </Suspense>
  );
}
