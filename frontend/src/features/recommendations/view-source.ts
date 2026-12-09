// Where the villager came from to a product page, sent with the view (CONTRACT.md § 4.4): the
// product links of the search, the places and the suggestions say it in `?from=`; any other way
// in (a typed address, a shared link, the cart) is "direct".

export const VIEW_SOURCES = ['search', 'category', 'recommendation', 'direct'] as const;
export type ViewSource = (typeof VIEW_SOURCES)[number];

/** The source of a view, from the `from` of the address; anything unknown is "direct". */
export function viewSourceOf(from: string | null | undefined): ViewSource {
  return VIEW_SOURCES.find((source) => source === from) ?? 'direct';
}
