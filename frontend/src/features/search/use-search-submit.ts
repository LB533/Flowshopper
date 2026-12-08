'use client';

import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';
import { criteriaOf, searchHref } from './search-params';

/**
 * Submit handler of the search forms. Without JavaScript they are plain GET forms to `/search`;
 * with it, the address is rewritten with only what is chosen (no `q=&sort=`), the page goes back
 * to 1, and the store moves to it without reloading. The fields linked to the form by their
 * `form` attribute (the filters, outside of it) are sent too.
 */
export function useSearchSubmit() {
  const router = useRouter();

  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = Object.fromEntries(
      [...new Set(data.keys())].map((key) => [key, data.getAll(key).map(String)]),
    );
    router.push(searchHref({ ...criteriaOf(params), page: 1 }));
  };
}
