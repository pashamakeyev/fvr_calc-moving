import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAddresses, createAddressSearch } from '../js/address-search.mjs';
const feature = (properties = {}, coordinates = [-73.985, 40.748]) => ({ geometry: { type: 'Point', coordinates }, properties });
test('Photon results preserve street numbers, city and exact coordinates', () => {
  const [result] = parseAddresses({ features: [feature({ name: 'Empire State Building', housenumber: '350', street: '5th Avenue', postcode: '10118', city: 'New York', country: 'United States' })] });
  assert.equal(result.lat, 40.748); assert.equal(result.lng, -73.985);
  assert.equal(result.title, 'Empire State Building');
  assert.equal(result.name, 'Empire State Building, 350 5th Avenue, 10118 New York, United States');
});
test('Unnamed houses and cities remain selectable; duplicate and invalid points are removed', () => {
  const house = feature({ housenumber: 10, street: 'Main Street', city: 'York' });
  const results = parseAddresses({ features: [house, house, feature({ city: 'Paris' }, [2.35, 48.85]), feature({ name: 'Invalid' }, [181, 91]), feature({ name: 'Invalid' }, [null, 50]), feature({})] });
  assert.equal(results.length, 2); assert.equal(results[0].title, '10 Main Street'); assert.equal(results[1].title, 'Paris');
  assert.deepEqual(parseAddresses({ features: [] }), []);
  assert.throws(() => parseAddresses({}), /Unexpected search response/);
});
test('Search encodes text, forwards cancellation, caches equivalent queries and skips short input', async () => {
  let calls = 0;
  const controller = new AbortController();
  const search = createAddressSearch(async (url, options) => {
    calls++;
    assert.equal(new URL(url).searchParams.get('q'), '10 Main Street');
    assert.equal(options.signal, controller.signal); assert.equal(options.credentials, 'omit');
    return { ok: true, json: async () => ({ features: [feature({ street: 'Main Street' })] }) };
  });
  assert.deepEqual(await search('ab'), []);
  const first = await search(' 10  Main Street ', controller.signal);
  assert.equal(await search('10 main street'), first); assert.equal(calls, 1);
});
test('Service errors are actionable and not cached', async () => {
  let calls = 0;
  const search = createAddressSearch(async () => { calls++; return { ok: false }; });
  await assert.rejects(search('New York'), /Press Enter to retry/);
  await assert.rejects(search('New York'), /Press Enter to retry/);
  assert.equal(calls, 2);
});
