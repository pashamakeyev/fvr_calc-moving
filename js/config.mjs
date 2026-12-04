// Demonstration values, not market rates. All money is in integer cents.
export const LIMITS = Object.freeze({ distanceTenthsMiles: 1000, floor: 20, carryFt: 300 });
export const RATES = Object.freeze({
  spacePercent: 115, baseAccessPercent: 100, stairsPercent: 8, carryPercent: 5,
  includedCarryFt: 50, carryBlockFt: 50, handlingHundredths: 60,
  packingHundredths: 30, disassemblyPersonMinutes: 30, speedMph: 30,
  minimumMinutes: 120, billingIncrement: 30, maximumMinutes: 480, maximumTrips: 3,
  laborCentsPerMoverMinute: 75, mileageCentsPerTenth: 15,
  boxMaterialsCents: 300, itemMaterialsCents: 600, heavyCents: 8000,
});
export const TRUCKS = Object.freeze([
  { id: 'small', name: 'Small truck', capacityCuFt: 400, cents: 7900 },
  { id: 'medium', name: 'Medium truck', capacityCuFt: 800, cents: 11900 },
  { id: 'large', name: 'Large truck', capacityCuFt: 1400, cents: 17900 },
].map(Object.freeze));
export const CATALOG = Object.freeze([
  ['small_box', 'Small box', 'Boxes', 3, 200, false, false, 'box'],
  ['medium_box', 'Medium box', 'Boxes', 5, 200, false, false, 'box'],
  ['large_box', 'Large box', 'Boxes', 8, 200, false, false, 'box'],
  ['sofa', 'Sofa', 'Living room', 70, 20, false, false, 'sofa'],
  ['armchair', 'Armchair', 'Living room', 25, 20, false, false, 'armchair'],
  ['single_bed', 'Single bed', 'Bedroom', 40, 20, true, false, 'bed'],
  ['double_bed', 'Double bed', 'Bedroom', 65, 20, true, false, 'bed'],
  ['wardrobe', 'Wardrobe', 'Bedroom', 80, 20, true, false, 'wardrobe'],
  ['dining_table', 'Dining table', 'Kitchen & dining', 40, 20, true, false, 'table'],
  ['chair', 'Chair', 'Kitchen & dining', 10, 20, false, false, 'chair'],
  ['desk', 'Desk', 'Office', 30, 20, false, false, 'desk'],
  ['fridge', 'Refrigerator', 'Kitchen & dining', 60, 20, false, false, 'fridge'],
  ['washing_machine', 'Washing machine', 'Kitchen & dining', 30, 20, false, false, 'washer'],
  ['piano', 'Upright piano', 'Special items', 100, 1, false, true, 'piano'],
].map(([id, name, category, volume, max, disassembly, heavy, icon]) =>
  Object.freeze({ id, name, category, volume, max, disassembly, heavy, icon })));
export const PRESETS = Object.freeze({
  studio: Object.freeze({ name: 'Studio', items: Object.freeze({ medium_box: 10, sofa: 1, double_bed: 1, desk: 1, chair: 2 }) }),
  one: Object.freeze({ name: '1 bedroom', items: Object.freeze({ medium_box: 20, sofa: 1, armchair: 1, double_bed: 1, wardrobe: 1, dining_table: 1, chair: 4, fridge: 1, washing_machine: 1 }) }),
  two: Object.freeze({ name: '2 bedrooms', items: Object.freeze({ medium_box: 30, large_box: 10, sofa: 1, armchair: 2, double_bed: 2, wardrobe: 2, dining_table: 1, chair: 6, desk: 1, fridge: 1, washing_machine: 1 }) }),
});
export const REASONS = Object.freeze({
  oversize_move: 'Your move needs more than 3 truck trips.',
  duration_exceeded: 'Your move exceeds 8 hours of billable time.',
  heavy_stairs: 'A heavy item needs stair access without an elevator.',
});
export const defaultInput = () => ({
  route: { distanceTenthsMiles: 100, pickup: { floor: 0, elevator: false, carryFt: 25 }, dropoff: { floor: 0, elevator: false, carryFt: 25 } },
  inventory: { ...PRESETS.studio.items }, services: { packing: false, disassembly: false },
});
