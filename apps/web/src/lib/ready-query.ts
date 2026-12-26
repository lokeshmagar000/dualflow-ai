/** The address of the Ready to upload page: the tab, the filters and the page number. Used by the page and its filters. */
export type ReadyQuery = { show: string; day?: string; kind?: string; left?: string; q?: string; page?: number };

/** Only what is set goes into the address, so "no filter" is just /ready?show=waiting. */
export function readyHref(query: ReadyQuery): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) p.set(k, String(v));
  return `/ready?${p}`;
}
