import assert from 'node:assert/strict';
import test from 'node:test';
import { portraitBird, sampleCount } from '../../assets/js/landing/cloud.js';

test('the article and homepage share the portrait sample budget', () => {
  const bird = portraitBird(390, 844);
  const counts = [1, 2, 3].map(ratio => sampleCount({ bird, ratio, compact: true }));
  assert.deepEqual(counts, [19301, 77205, 128000]);
});

test('the bird stays above the water and within the portrait frame', () => {
  for (const [width, height] of [[320, 568], [390, 844], [430, 932], [768, 1024]]) {
    const [x, y, w, h] = portraitBird(width, height);
    assert.ok(x > 0 && x + w < width);
    assert.ok(y > .38 * height && y + h < .85 * height);
  }
});

test('sampling remains bounded on narrow and very large displays', () => {
  for (const compact of [true, false]) {
    assert.equal(sampleCount({ bird: [0, 0, 20, 20], ratio: 1, compact }), 9800);
    assert.equal(sampleCount({ bird: [0, 0, 1800, 1600], ratio: 2, compact }), compact ? 128000 : 116000);
  }
});
