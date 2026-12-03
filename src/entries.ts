import { normalizeTagInput, validateTagName } from './tags';

// What the picker shows, independent of the vscode API so it can be unit-tested.
export type PickEntry =
  | { kind: 'separator'; label: string }
  | { kind: 'tag'; tag: string; source: 'recent' | 'preset' }
  // `input` is what the user typed; `tag` is its normalized form; `existing` when tag is already known.
  | { kind: 'create'; tag: string; input: string; existing: boolean }
  | { kind: 'invalid'; reason: string };

/**
 * Builds picker entries for the typed `value`.
 * - Typed text is normalized first (spaces become "_").
 * - A valid name that is not typed exactly as a known tag gets a "create" entry placed first.
 *   It is marked `existing` when normalization turned it into a known tag ("user information").
 * - An invalid non-blank value gets an "invalid" entry (accepting it does nothing).
 * - Recent tags come before presets; a preset already in recents is not repeated.
 * Inputs are expected to be sanitized (valid, deduplicated) lists.
 */
export function buildEntries(value: string, recents: readonly string[], presets: readonly string[]): PickEntry[] {
  const entries: PickEntry[] = [];
  const known = new Set([...recents, ...presets]);
  const tag = normalizeTagInput(value);

  if (tag.length > 0) {
    const validation = validateTagName(tag);
    if (!validation.ok) {
      entries.push({ kind: 'invalid', reason: validation.reason });
    } else if (value !== tag || !known.has(tag)) {
      entries.push({ kind: 'create', tag, input: value, existing: known.has(tag) });
    }
  }

  if (recents.length > 0) {
    entries.push({ kind: 'separator', label: 'Recent' });
    for (const t of recents) {
      entries.push({ kind: 'tag', tag: t, source: 'recent' });
    }
  }

  const remainingPresets = presets.filter((t) => !recents.includes(t));
  if (remainingPresets.length > 0) {
    entries.push({ kind: 'separator', label: 'Presets' });
    for (const t of remainingPresets) {
      entries.push({ kind: 'tag', tag: t, source: 'preset' });
    }
  }

  return entries;
}
