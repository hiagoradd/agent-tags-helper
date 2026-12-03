// Pure tag logic: no vscode import, so it can be unit-tested with node:test.

export const MAX_TAG_LENGTH = 64;

// Deliberately conservative ASCII subset of XML names (not the full XML Name grammar).
const TAG_PATTERN = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

export type TagValidation = { ok: true } | { ok: false; reason: string };

export function validateTagName(input: string): TagValidation {
  if (input.length === 0) {
    return { ok: false, reason: 'Type a tag name.' };
  }
  if (input.length > MAX_TAG_LENGTH) {
    return { ok: false, reason: `Use at most ${MAX_TAG_LENGTH} characters.` };
  }
  if (!TAG_PATTERN.test(input)) {
    return {
      ok: false,
      reason: 'Start with a letter or _, then letters, digits, _ . or -. No spaces, brackets or attributes.',
    };
  }
  return { ok: true };
}

/**
 * Turns free text typed in the picker into a tag name candidate:
 * trims the ends and replaces each run of whitespace with a single "_".
 * "user information" → "user_information". The result still needs validation.
 */
export function normalizeTagInput(input: string): string {
  return input.trim().replace(/\s+/g, '_');
}

export function isValidTagName(input: string): boolean {
  return validateTagName(input).ok;
}

export const CURSOR_LEFT = {
  csi: '\x1b[D',
  ss3: '\x1bOD',
} as const;

export type CursorKeys = keyof typeof CURSOR_LEFT;

/**
 * Text that inserts `<tag></tag>` and then moves the cursor left by the
 * length of the closing tag, leaving it between the pair. Never contains CR/LF.
 */
export function buildInsertion(tag: string, cursorKeys: CursorKeys = 'csi'): string {
  const validation = validateTagName(tag);
  if (!validation.ok) {
    throw new Error(`Invalid tag name "${tag}": ${validation.reason}`);
  }
  const opening = `<${tag}>`;
  const closing = `</${tag}>`;
  return opening + closing + CURSOR_LEFT[cursorKeys].repeat(closing.length);
}

/** Keeps valid names only, removing duplicates while preserving order. */
export function sanitizeTagList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && isValidTagName(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}
