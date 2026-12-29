import assert from 'node:assert/strict';
import test from 'node:test';
import { Scatter } from '../../assets/js/landing/scatter.js';

function ink(...points) {
  const data = points.flatMap(([x, y, gain = 1]) => [x, y, 2, 1, gain]);
  return new Scatter(Float32Array.from(data), 5, 64);
}

function offset(field, id = 0) {
  return Math.hypot(field.offsets[id * 2], field.offsets[id * 2 + 1]);
}

test('only nearby particles fly out, each with its own velocity', () => {
  const field = ink([0, 0], [0, 0], [10, 0], [-10, 0], [65, 0]);
  assert.equal(field.step(10), false);
  field.move(0, 0);
  field.step(20);
  assert.ok(offset(field) > 0);
  assert.notEqual(offset(field), offset(field, 1));
  assert.ok(field.offsets[4] > 0 && field.offsets[6] < 0);
  assert.equal(offset(field, 4), 0);
});

test('a fast stroke crosses thin lettering even within one frame', () => {
  for (const coalesced of [true, false]) {
    const field = ink([0, 2], [0, 78]);
    field.move(-180, 0, 1);
    if (!coalesced) field.step(8);
    field.move(180, 0, 14);
    field.step(16);
    assert.ok(offset(field) > 0);
    assert.equal(offset(field, 1), 0);
  }
});

test('a pause or re-entry does not join two unrelated strokes', () => {
  for (const pause of [false, true]) {
    const field = ink([0, 0]);
    field.move(-180, 0, 1);
    field.step(8);
    if (!pause) field.leave();
    const time = pause ? 1000 : 15;
    field.move(180, 0, time);
    assert.equal(field.step(time + 1), false);
  }
});

test('the trail keeps moving after the pointer leaves and settles exactly', () => {
  const peaks = [];
  for (const hz of [30, 60, 120]) {
    const field = ink([0, 0], [390, 0]);
    field.move(0, 0, 1);
    field.step(10);
    const first = offset(field);
    field.move(390, 0, 15);
    field.step(10 + 1000 / hz);
    field.leave();
    assert.ok(offset(field) > first && offset(field, 1) > 0);
    for (let i = 2; i <= hz * 2; i++) {
      field.step(10 + 1000 * i / hz);
      if (i === hz / 10) peaks.push(offset(field));
    }
    assert.equal(field.step(2200), false);
    assert.deepEqual([...field.offsets], [0, 0, 0, 0]);
  }
  assert.ok(peaks[0] > 10 && Math.max(...peaks) - Math.min(...peaks) < .001);
});

test('the open menu uses its own anchors and keeps focus lines steady', () => {
  const vertex = kind => [18, 18, 0, kind, 1, 1, .3, 1, 200, 10, 1, 1];
  const field = new Scatter(Float32Array.from([7, 8, 9, 10].flatMap(vertex)), 12, 64);
  field.move(200, 10);
  assert.equal(field.step(10, false), false);
  field.move(200, 10);
  field.step(26, true);
  assert.ok(offset(field) > 0 && offset(field, 1) > 0);
  assert.equal(offset(field, 2), 0);
  assert.equal(offset(field, 3), 0); // The reading link is hidden while the menu is open.
  field.reset();
  assert.equal(field.step(42), false);
  field.move(18, 18);
  field.step(60, false);
  assert.ok(offset(field) > 0);
  assert.equal(offset(field, 2), 0);
  assert.ok(offset(field, 3) > 0);
});
