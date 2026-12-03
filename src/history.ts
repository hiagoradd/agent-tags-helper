import { sanitizeTagList } from './tags';

/** Moves `tag` to the front of the recent list, deduplicated (case-sensitive) and bounded. */
export function addRecent(stored: unknown, tag: string, max: number): string[] {
  const limit = Math.max(0, Math.floor(max));
  const current = sanitizeTagList(stored).filter((t) => t !== tag);
  return [tag, ...current].slice(0, limit);
}
