import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute } from '../js/route.mjs';
const payload = distance => ({ code: 'Ok', routes: [{ distance, geometry: { coordinates: [[-74, 40], [-73, 41]] } }] });
test('Road distance converts meters to tenths of a mile and converts coordinate order', () => {
  assert.deepEqual(parseRoute(payload(16093.44)), { distance: 100, geometry: [[40, -74], [41, -73]] });
  assert.equal(parseRoute(payload(0)).distance, 0);
  assert.equal(parseRoute(payload(160.9344)).distance, 1);
});
test('Missing route, invalid distances and invalid geometry never become a quote', () => {
  for (const p of [null, {}, { code: 'NoRoute' }, payload(-1), payload(NaN), payload('100'), { code: 'Ok', routes: [{ distance: 1, geometry: { coordinates: [[0, 0], [Infinity, 90]] } }] }]) assert.throws(() => parseRoute(p), /No driving route/);
});
test('Routes beyond the local calculator limit have an actionable error', () => {
  assert.equal(parseRoute(payload(160934.4)).distance, 1000);
  assert.throws(() => parseRoute(payload(170000)), /up to 100 mi/);
});
