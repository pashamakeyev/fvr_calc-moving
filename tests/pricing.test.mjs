import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMovingQuote as quote, parseNumericField } from '../js/pricing.mjs';
import { CATALOG, PRESETS, TRUCKS, RATES, defaultInput } from '../js/config.mjs';

const input = (inventory = PRESETS.studio.items, changes = {}) => {
  const value = defaultInput(); value.inventory = { ...inventory };
  if (changes.distance !== undefined) value.route.distanceTenthsMiles = changes.distance;
  for (const point of ['pickup', 'dropoff']) Object.assign(value.route[point], changes[point]);
  Object.assign(value.services, changes.services);
  return value;
};
// Expected amounts and durations transcribed from the specification, not from quote().
const cases = [
  ['M01', input(), 271, 'small', 2, 1, 102, 120, 27400],
  ['M02', input(PRESETS.one.items), 587, 'medium', 2, 1, 197, 210, 44900],
  ['M03', input(PRESETS.two.items), 989, 'large', 3, 1, 218, 240, 73400],
  ['M04', input(undefined, { services: { packing: true } }), 271, 'small', 2, 1, 138, 150, 37900],
  ['M05', input(undefined, { services: { packing: true, disassembly: true } }), 271, 'small', 2, 1, 153, 180, 42400],
  ['M06', input(undefined, { pickup: { floor: 2 }, dropoff: { floor: 3 } }), 271, 'small', 2, 1, 134, 150, 31900],
  ['M07', input(undefined, { pickup: { floor: 2, elevator: true }, dropoff: { floor: 3, elevator: true } }), 271, 'small', 2, 1, 102, 120, 27400],
  ['M08', input(undefined, { pickup: { carryFt: 150 }, dropoff: { carryFt: 100 } }), 271, 'small', 2, 1, 114, 120, 27400],
  ['M09', input(undefined, { distance: 0 }), 271, 'small', 2, 1, 82, 120, 25900],
  ['M10', input(undefined, { distance: 1 }), 271, 'small', 2, 1, 83, 120, 25915],
  ['M11', input({ piano: 1 }), 115, 'small', 4, 1, 38, 120, 53400],
  ['M12', input({ medium_box: 67, small_box: 4 }), 400, 'small', 2, 1, 140, 150, 31900],
  ['M13', input({ medium_box: 69, small_box: 1 }), 401, 'medium', 2, 1, 141, 150, 35900],
  ['M14', input({ medium_box: 139 }), 800, 'medium', 2, 1, 260, 270, 53900],
  ['M15', input({ medium_box: 138, small_box: 2 }), 801, 'large', 3, 1, 181, 210, 66650],
  ['M16', input({ large_box: 150, small_box: 4, medium_box: 1 }), 1400, 'large', 3, 1, 300, 300, 86900],
  ['M17', input({ large_box: 150, small_box: 6 }), 1401, 'large', 3, 2, 341, 360, 103400],
  ['M22', input({ large_box: 200 }, { distance: 186 }), 1840, 'large', 3, 2, 480, 480, 134270],
];
for (const [id, value, volume, truck, crew, trips, service, billable, cents] of cases) {
  test(`${id}: ${cents / 100} USD, ${service}/${billable} minutes`, () => {
    const result = quote(value);
    assert.equal(result.status, 'estimated'); assert.deepEqual(result.reasons, []);
    assert.equal(result.currency, 'USD'); assert.equal(result.inventory.loadedVolume, volume);
    assert.deepEqual(result.recommendation, { truckId: truck, capacityCuFt: TRUCKS.find(t => t.id === truck).capacityCuFt, crewSize: crew, trips, legs: trips * 2 - 1 });
    assert.equal(result.time.serviceMinutes, service); assert.equal(result.time.billableMinutes, billable);
    assert.equal(result.costs.totalCents, cents);
    assert.equal(result.costs.totalCents, Object.entries(result.costs).filter(([k]) => k !== 'totalCents').reduce((s, [, v]) => s + v, 0));
    assert.ok(Object.values(result.costs).every(Number.isInteger));
  });
}
const manualCases = [
  ['M18', input({ large_box: 150, small_box: 6 }, { distance: 1000 }), ['duration_exceeded']],
  ['M19', input({ piano: 1 }, { pickup: { floor: 2 } }), ['heavy_stairs']],
  ['M20', input({ large_box: 200, medium_box: 200, wardrobe: 20 }), ['oversize_move', 'duration_exceeded']],
  ['M21', input({ large_box: 200, medium_box: 200 }), ['duration_exceeded']],
  ['M23', input({ large_box: 200 }, { distance: 187 }), ['duration_exceeded']],
  ['All reasons in fixed order', input({ large_box: 200, medium_box: 200, wardrobe: 20, piano: 1 }, { pickup: { floor: 1 } }), ['oversize_move', 'duration_exceeded', 'heavy_stairs']],
];
for (const [id, value, reasons] of manualCases) test(`${id}: manual, no costs`, () => {
  const result = quote(value);
  assert.equal(result.status, 'manual'); assert.deepEqual(result.reasons, reasons);
  assert.equal(result.costs, null); assert.ok(result.recommendation); assert.ok(result.time);
});
test('M24: empty inventory is incomplete, without resources, time or costs', () => {
  const result = quote(input({}));
  assert.equal(result.status, 'incomplete'); assert.deepEqual(result.reasons, ['empty_inventory']);
  assert.equal(result.costs, null); assert.equal(result.time, null); assert.equal(result.recommendation, null);
  assert.ok(Object.values(result.inventory).every(v => v === 0));
});
test('Configuration: 14 unique items, exact presets, valid counts and integer prices', () => {
  assert.equal(CATALOG.length, 14); assert.equal(new Set(CATALOG.map(i => i.id)).size, 14);
  assert.deepEqual(Object.values(PRESETS).map(p => quote(input(p.items)).inventory.rawVolume), [235, 510, 860]);
  for (const p of Object.values(PRESETS)) for (const [id, count] of Object.entries(p.items)) {
    const item = CATALOG.find(i => i.id === id); assert.ok(item); assert.ok(count <= item.max);
  }
  assert.deepEqual(TRUCKS.map(t => [t.capacityCuFt, t.cents]), [[400, 7900], [800, 11900], [1400, 17900]]);
  for (const [key, value] of Object.entries(RATES)) if (key.toLowerCase().includes('cents')) assert.ok(Number.isInteger(value));
  assert.equal(CATALOG.filter(i => i.heavy).length, 1);
  assert.deepEqual(CATALOG.filter(i => i.disassembly).map(i => i.id), ['single_bed', 'double_bed', 'wardrobe', 'dining_table']);
});
test('Exact labor components, minimum, packing and disassembly not charged twice', () => {
  const plain = quote(input()); assert.equal(plain.time.minimumApplied, true);
  assert.deepEqual(plain.costs, { laborCents: 18000, truckCents: 7900, mileageCents: 1500, materialsCents: 0, heavyCents: 0, totalCents: 27400 });
  const packed = quote(input(undefined, { services: { packing: true, disassembly: true } }));
  assert.equal(packed.time.packingMinutes, 36); assert.equal(packed.time.disassemblyMinutes, 15);
  assert.equal(packed.costs.materialsCents, 6000); assert.equal(packed.costs.laborCents, 27000);
  assert.equal(quote(input({ piano: 1 })).costs.heavyCents, 8000);
  const exact120 = quote(input({ medium_box: 58 }, { distance: 95 })); // loaded 334; handling 101 + travel 19
  assert.equal(exact120.time.serviceMinutes, 120); assert.equal(exact120.time.minimumApplied, false);
});
test('Carry blocks: 50 included, 51 starts next block; endpoints independent', () => {
  assert.equal(quote(input(undefined, { pickup: { carryFt: 50 } })).time.handlingMinutes, 82);
  assert.equal(quote(input(undefined, { pickup: { carryFt: 51 } })).time.handlingMinutes, 86);
  assert.equal(quote(input(undefined, { pickup: { carryFt: 51 }, dropoff: { carryFt: 51 } })).time.handlingMinutes, 90);
});
test('Function is deterministic and does not mutate frozen input', () => {
  const value = input(); const before = structuredClone(value);
  [value, value.route, value.route.pickup, value.route.dropoff, value.inventory, value.services].forEach(Object.freeze);
  assert.deepEqual(quote(value), quote(value)); assert.deepEqual(value, before);
});
test('Validation rejects malformed objects and missing mandatory fields', () => {
  for (const value of [null, [], 3, 'input', undefined, true, new Date()]) assert.throws(() => quote(value), TypeError);
  for (const path of ['route', 'inventory', 'services', 'route.pickup', 'route.dropoff', 'route.distanceTenthsMiles', 'route.pickup.floor', 'route.pickup.elevator', 'route.pickup.carryFt', 'services.packing', 'services.disassembly']) {
    const value = input(); const keys = path.split('.'); const key = keys.pop(); let obj = value;
    for (const k of keys) obj = obj[k]; delete obj[key]; assert.throws(() => quote(value), { name: /TypeError|RangeError/ });
  }
  for (const key of ['route', 'inventory', 'services']) for (const invalid of [[], null, 'object']) {
    const value = input(); value[key] = invalid; assert.throws(() => quote(value), TypeError);
  }
});
for (const [path, max] of [['route.distanceTenthsMiles', 1000], ['route.pickup.floor', 20], ['route.dropoff.floor', 20], ['route.pickup.carryFt', 300], ['route.dropoff.carryFt', 300], ['inventory.medium_box', 200], ['inventory.piano', 1]]) {
  test(`Validation: ${path} rejects empty, fractional, negative, oversized, nonfinite and coerced values`, () => {
    for (const invalid of [-1, max + 1, .5, NaN, Infinity, -Infinity, '', '2', null, false, undefined]) {
      const value = input(); const keys = path.split('.'); const key = keys.pop(); let obj = value;
      for (const k of keys) obj = obj[k]; obj[key] = invalid;
      assert.throws(() => quote(value), { name: /TypeError|RangeError/ });
    }
  });
}
test('Flags must be booleans; inconsistent dependencies rejected', () => {
  for (const invalid of ['false', 0, 1, null, undefined]) {
    const value = input(); value.services.packing = invalid; assert.throws(() => quote(value), TypeError);
    const second = input(); second.route.pickup.elevator = invalid; assert.throws(() => quote(second), TypeError);
  }
  assert.throws(() => quote(input(undefined, { pickup: { elevator: true } })), RangeError);
  assert.throws(() => quote(input({ small_box: 1 }, { services: { disassembly: true } })), RangeError);
  assert.throws(() => quote(input({ unknown_item: 1 })), RangeError);
});
test('Every catalog item respects its own maximum', () => {
  for (const i of CATALOG) {
    assert.doesNotThrow(() => quote(input({ [i.id]: i.max })));
    assert.throws(() => quote(input({ [i.id]: i.max + 1 })), RangeError);
  }
});
test('UI parsing validates the entire string and preserves temporary invalid input', () => {
  for (const s of ['', ' ', '-1', '100.1', '1.23', 'NaN', 'Infinity', '1mi', '1e1', '.1', '1.', '2,5']) assert.equal(parseNumericField(s, 100, true), null, s);
  for (const [s, n] of [['0', 0], ['0.1', 1], ['10', 100], ['100.0', 1000], [' 2.5 ', 25]]) assert.equal(parseNumericField(s, 100, true), n);
  for (const s of ['', '-1', '1.0', '1.5', '21', 'Infinity', '2ft']) assert.equal(parseNumericField(s, 20), null, s);
  assert.equal(parseNumericField('0', 20), 0); assert.equal(parseNumericField('20', 20), 20);
});
