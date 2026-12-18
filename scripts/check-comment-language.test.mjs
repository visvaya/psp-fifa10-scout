import assert from 'node:assert/strict';
import { test } from 'node:test';

import { commentsWithLines, languageProblems, parseConfig, polishWordsIn } from './check-comment-language.mjs';

const words = ['jest', 'dla', 'pobiera', 'dane', 'zwraca'];
const config = { minWords: 2, words, ignore: [] };

test('comments get the line they start on, also after non-ASCII text', () => {
  const source = `const t = "${String.fromCodePoint(0x142)}${String.fromCodePoint(0x105)}";\n// next`;
  const start = source.indexOf('//');
  assert.deepEqual(commentsWithLines(source, [{ start, value: ' next' }]), [{ line: 2, text: ' next' }]);
  const three = 'a // one\nb\n// two\n// three';
  const starts = [three.indexOf('// one'), three.indexOf('// two'), three.indexOf('// three')];
  assert.deepEqual(
    commentsWithLines(three, starts.map((offset) => ({ start: offset, value: '' }))).map(({ line }) => line),
    [1, 3, 4],
  );
});

test('whole words match after folding, the stroked l included', () => {
  assert.deepEqual(polishWordsIn('Pobiera dane', words), ['pobiera', 'dane']);
  const text = `G${String.fromCodePoint(0x142)}${String.fromCodePoint(0xf3)}wny uk${String.fromCodePoint(0x142)}ad`;
  assert.deepEqual(polishWordsIn(text, ['glowny', 'uklad']), ['glowny', 'uklad']);
  assert.deepEqual(polishWordsIn('adjusted jester', words), []);
});

test('a Polish comment is reported with the fix, an English one and a single shared word are not', () => {
  const [problem, ...rest] = languageProblems('lib/a.ts', [{ line: 3, text: ' Pobiera dane dla widoku' }], config);
  assert.deepEqual(rest, []);
  assert.match(problem, /^lib[/]a[.]ts:3: .*translate it[.]$/);
  assert.doesNotMatch(problem, /letter|character/i);
  assert.deepEqual(languageProblems('lib/a.ts', [{ line: 1, text: " Reads the row for jest tests" }], config), []);
});

test('the word list is validated', () => {
  assert.equal(parseConfig({ minWords: 2, words: ['dla'] }).ok, true);
  assert.deepEqual(parseConfig({ minWords: 2, words: ['dla'] }).value.ignore, []);
  assert.equal(parseConfig({ minWords: 0, words: [] }).ok, false);
  assert.equal(parseConfig({ minWords: 2, words: ['Dla'] }).ok, false);
  assert.equal(parseConfig({ minWords: 2, words: [], ignore: 'public/' }).ok, false);
});
