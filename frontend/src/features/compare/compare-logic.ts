/** Side by side, 2 or 3 products at most (#30): more would not fit a phone in portrait. */
export const MAX_COMPARED = 3;

/**
 * The products chosen after a click on "Compare" for one of them: added, or taken out when it
 * was there. A fourth one is refused, and the list stays as it was.
 */
export function toggleId(ids: string[], id: string): { ids: string[]; isRefused: boolean } {
  if (ids.includes(id)) return { ids: ids.filter((other) => other !== id), isRefused: false };
  if (ids.length >= MAX_COMPARED) return { ids, isRefused: true };
  return { ids: [...ids, id], isRefused: false };
}

/** The products of `/compare?ids=a,b,c`: each once, 3 at most, empty ones left out. */
export function parseIds(param: string | string[] | undefined): string[] {
  const raw = Array.isArray(param) ? param.join(',') : (param ?? '');
  const ids = raw
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  return [...new Set(ids)].slice(0, MAX_COMPARED);
}

/** The address of the comparison of these products. */
export function comparePath(ids: string[]): string {
  return `/compare?ids=${ids.map(encodeURIComponent).join(',')}`;
}
