import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { buildInsertion, MAX_TAG_LENGTH, normalizeTagInput, sanitizeTagList, validateTagName } from '../tags';
import { addRecent } from '../history';
import { buildEntries } from '../entries';

test('accepts conservative tag names', () => {
  for (const name of ['context', 'user_information', '_x', 'a1', 'v1.2', 'expected-behavior', 'A_b.c-9']) {
    assert.equal(validateTagName(name).ok, true, name);
  }
});

test('rejects invalid tag names', () => {
  const bad = [
    '', ' ', 'two words', ' context', 'context ', '1abc', '-a', '.a', '<a>', 'a>', 'a<b',
    'a b="c"', 'a\tb', 'a\nb', 'a\x1b', 'café', 'a/b', 'a:b', 'x'.repeat(MAX_TAG_LENGTH + 1),
  ];
  for (const name of bad) {
    assert.equal(validateTagName(name).ok, false, JSON.stringify(name));
  }
  assert.equal(validateTagName('x'.repeat(MAX_TAG_LENGTH)).ok, true);
});

test('buildInsertion produces pair plus left moves equal to closing length', () => {
  const text = buildInsertion('user_information');
  const closing = '</user_information>';
  assert.equal(text, '<user_information>' + closing + '\x1b[D'.repeat(closing.length));
  assert.ok(!/[\r\n]/.test(text));
});

test('buildInsertion supports application cursor keys', () => {
  assert.equal(buildInsertion('a', 'ss3'), '<a></a>' + '\x1bOD'.repeat(4));
});

test('buildInsertion refuses invalid names', () => {
  assert.throws(() => buildInsertion('a b'));
  assert.throws(() => buildInsertion(''));
});

test('sanitizeTagList drops invalid, non-string and duplicate values', () => {
  assert.deepEqual(sanitizeTagList(['a', 'a', 'b c', 3, null, 'b']), ['a', 'b']);
  assert.deepEqual(sanitizeTagList(undefined), []);
  assert.deepEqual(sanitizeTagList('a'), []);
});

test('addRecent puts newest first, deduplicates and bounds', () => {
  assert.deepEqual(addRecent(undefined, 'a', 3), ['a']);
  assert.deepEqual(addRecent(['b', 'a', 'c'], 'a', 3), ['a', 'b', 'c']);
  assert.deepEqual(addRecent(['b', 'c', 'd'], 'a', 3), ['a', 'b', 'c']);
  assert.deepEqual(addRecent(['b', 'bad name'], 'a', 5), ['a', 'b']);
  assert.deepEqual(addRecent(['A'], 'a', 5), ['a', 'A']); // case-sensitive
  assert.deepEqual(addRecent(['b'], 'a', 0), []);
});

test('buildEntries: empty value lists recents then remaining presets', () => {
  const entries = buildEntries('', ['examples'], ['context', 'examples']);
  assert.deepEqual(entries, [
    { kind: 'separator', label: 'Recent' },
    { kind: 'tag', tag: 'examples', source: 'recent' },
    { kind: 'separator', label: 'Presets' },
    { kind: 'tag', tag: 'context', source: 'preset' },
  ]);
});

test('normalizeTagInput trims and turns whitespace runs into underscores', () => {
  assert.equal(normalizeTagInput('user information'), 'user_information');
  assert.equal(normalizeTagInput('  expected   behavior '), 'expected_behavior');
  assert.equal(normalizeTagInput('a\tb'), 'a_b');
  assert.equal(normalizeTagInput('context'), 'context');
  assert.equal(normalizeTagInput('   '), '');
});

test('buildEntries: new valid name puts create first', () => {
  const entries = buildEntries('cont', [], ['context']);
  assert.deepEqual(entries[0], { kind: 'create', tag: 'cont', input: 'cont', existing: false });
});

test('buildEntries: text with spaces is formatted into a new tag', () => {
  const entries = buildEntries('slack thread', [], ['context']);
  assert.deepEqual(entries[0], { kind: 'create', tag: 'slack_thread', input: 'slack thread', existing: false });
});

test('buildEntries: text with spaces matching a known tag is offered as existing', () => {
  const entries = buildEntries('user information', [], ['user_information']);
  assert.deepEqual(entries[0], {
    kind: 'create', tag: 'user_information', input: 'user information', existing: true,
  });
});

test('buildEntries: blank input shows only lists', () => {
  const entries = buildEntries('   ', [], ['context']);
  assert.equal(entries[0].kind, 'separator');
});

test('buildEntries: exact known name has no create entry', () => {
  const entries = buildEntries('context', ['examples'], ['context']);
  assert.ok(!entries.some((e) => e.kind === 'create'));
});

test('buildEntries: case differs from preset still offers create', () => {
  const entries = buildEntries('Context', [], ['context']);
  assert.deepEqual(entries[0], { kind: 'create', tag: 'Context', input: 'Context', existing: false });
});

test('buildEntries: invalid value yields invalid entry, never create', () => {
  const entries = buildEntries('a <b>', [], ['context']);
  assert.equal(entries[0].kind, 'invalid');
  assert.ok(!entries.some((e) => e.kind === 'create'));
});
