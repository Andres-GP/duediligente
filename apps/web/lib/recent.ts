/** Companies the visitor opened, kept only in their browser. */
export interface Recent {
  readonly nit: string;
  readonly name: string;
  readonly city: string;
}

const KEY = "dd:recent";
const MAX = 6;

export function readRecent(): Recent[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as Recent[]).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(item: Recent): Recent[] {
  const next = [item, ...readRecent().filter((r) => r.nit !== item.nit)].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: recents are a nicety, not a feature.
  }
  return next;
}
