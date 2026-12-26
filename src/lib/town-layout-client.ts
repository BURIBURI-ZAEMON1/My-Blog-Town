import type { TownLayout } from '../data/town-layout';

let cachedLayout: TownLayout | undefined;
let inflightRequest: Promise<TownLayout> | undefined;

export function primeTownLayout(layout?: TownLayout): void {
  if (layout) cachedLayout = layout;
}

export function getCachedTownLayout(): TownLayout | undefined {
  return cachedLayout;
}

export function loadTownLayout(): Promise<TownLayout> {
  if (cachedLayout) return Promise.resolve(cachedLayout);
  if (inflightRequest) return inflightRequest;
  const request = fetch('/data/town-layout.json')
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !Array.isArray((data as TownLayout).plots)) {
        throw new Error('Invalid town layout payload');
      }
      cachedLayout = data as TownLayout;
      return cachedLayout;
    })
    .finally(() => {
      inflightRequest = undefined;
    });
  inflightRequest = request;
  return request;
}
