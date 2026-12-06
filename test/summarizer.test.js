import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SUMMARY_CHARS, summarize } from '../server/summarizer.js';

test('returns empty string for empty or whitespace input', () => {
  assert.equal(summarize(''), '');
  assert.equal(summarize('   \n  '), '');
  assert.equal(summarize(undefined), '');
});

test('returns short text unchanged', () => {
  assert.equal(summarize('One sentence only.'), 'One sentence only.');
});

test('selects a subset of sentences in original order', () => {
  const text =
    'Cats are small animals. Cats like to sleep and cats like to hunt. ' +
    'The weather was fine. Dogs bark loudly. Cats groom themselves daily. ' +
    'Birds fly south. Cats purr when they are happy.';
  const result = summarize(text);
  assert.ok(result.length < text.length);
  assert.match(result, /[Cc]ats/);
  const sentences = text.split(/(?<=\.)\s+/);
  const picked = sentences.filter((s) => result.includes(s));
  assert.equal(picked.join(' '), result);
});

test('works without punctuation and caps the length', () => {
  const result = summarize('word '.repeat(2000));
  assert.ok(Array.from(result).length <= MAX_SUMMARY_CHARS);
  assert.ok(result.length > 0);
});

test('handles non-ASCII text', () => {
  const result = summarize('Über große Städte. Ça va très bien. 日本語の文章です。 Ещё одно предложение.');
  assert.ok(result.length > 0);
});

test('is fast and capped for 20,000 characters', () => {
  const text = 'The quick brown fox jumps over the lazy dog. '.repeat(500);
  const start = performance.now();
  const result = summarize(text);
  assert.ok(performance.now() - start < 500);
  assert.ok(Array.from(result).length <= MAX_SUMMARY_CHARS);
});

test('is deterministic', () => {
  const text = 'Alpha beta gamma. Beta gamma delta. Gamma delta epsilon. Delta epsilon zeta. Epsilon zeta eta.';
  assert.equal(summarize(text), summarize(text));
});
