import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PLACES, findPlace } from '@/features/island/places';

// Every place is known at build time: the pages are prerendered. Any other slug is a 404 (below).
export function generateStaticParams() {
  return PLACES.map((place) => ({ slug: place.slug }));
}

export async function generateMetadata({ params }: PageProps<'/place/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  return { title: findPlace(slug)?.name };
}

// A place of the island: the shared layout shows its interior from the URL.
export default async function PlacePage({ params }: PageProps<'/place/[slug]'>) {
  const { slug } = await params;
  if (!findPlace(slug)) notFound();
  return null;
}
