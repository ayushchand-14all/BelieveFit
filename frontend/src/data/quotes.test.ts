import test from 'node:test';
import assert from 'node:assert/strict';
import { createShuffledQueue, FITNESS_QUOTES } from './quotes';

test('FITNESS_QUOTES contains exactly 100 unique non-empty trimmed quotes', () => {
  assert.equal(FITNESS_QUOTES.length, 100);
  const trimmed = FITNESS_QUOTES.map((q) => q.trim());
  for (const quote of trimmed) {
    assert.ok(quote.length > 0, 'quote must not be empty');
  }
  assert.equal(new Set(trimmed).size, 100, 'all 100 quotes must be unique');
});

test('createShuffledQueue contains every index exactly once', () => {
  const queue = createShuffledQueue(100);
  assert.equal(queue.length, 100);
  const sorted = [...queue].sort((a, b) => a - b);
  for (let i = 0; i < 100; i += 1) {
    assert.equal(sorted[i], i);
  }
});

test('createShuffledQueue prevents immediate repeat across cycle boundaries', () => {
  for (let run = 0; run < 20; run += 1) {
    const queue = createShuffledQueue(100, 42);
    assert.notEqual(queue[0], 42);
    assert.equal(new Set(queue).size, 100);
  }
});
