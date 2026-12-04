import { CATALOG, LIMITS, RATES as R, TRUCKS } from './config.mjs';

function record(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError(`${name} must be an object`);
}
function integer(value, max, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${name} must be a finite number`);
  if (!Number.isInteger(value) || value < 0 || value > max) throw new RangeError(`${name} must be an integer from 0 to ${max}`);
}
function boolean(value, name) {
  if (typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`);
}

export function calculateMovingQuote(input) {
  record(input, 'input');
  const { route, inventory, services } = input;
  record(route, 'route'); record(inventory, 'inventory'); record(services, 'services');
  integer(route.distanceTenthsMiles, LIMITS.distanceTenthsMiles, 'distanceTenthsMiles');
  for (const point of ['pickup', 'dropoff']) {
    record(route[point], point);
    const { floor, elevator, carryFt } = route[point];
    integer(floor, LIMITS.floor, `${point}.floor`);
    integer(carryFt, LIMITS.carryFt, `${point}.carryFt`);
    boolean(elevator, `${point}.elevator`);
    if (floor === 0 && elevator) throw new RangeError('Ground floor cannot have an elevator');
  }
  boolean(services.packing, 'packing'); boolean(services.disassembly, 'disassembly');
  for (const id of Object.keys(inventory)) if (!CATALOG.some(item => item.id === id)) throw new RangeError(`Unknown inventory ID: ${id}`);
  const counts = { rawVolume: 0, loadedVolume: 0, boxCount: 0, nonBoxCount: 0, heavyCount: 0, disassemblyCount: 0 };
  for (const item of CATALOG) {
    const quantity = Object.hasOwn(inventory, item.id) ? inventory[item.id] : 0;
    integer(quantity, item.max, item.id);
    counts.rawVolume += item.volume * quantity;
    counts[item.category === 'Boxes' ? 'boxCount' : 'nonBoxCount'] += quantity;
    if (item.heavy) counts.heavyCount += quantity;
    if (item.disassembly) counts.disassemblyCount += quantity;
  }
  if (services.disassembly && counts.disassemblyCount === 0) throw new RangeError('No items eligible for disassembly');
  const base = { status: 'incomplete', currency: 'USD', reasons: ['empty_inventory'], inventory: counts, recommendation: null, time: null, costs: null };
  if (!counts.rawVolume) return base;
  counts.loadedVolume = Math.ceil(counts.rawVolume * R.spacePercent / 100);
  const truck = TRUCKS.find(t => t.capacityCuFt >= counts.loadedVolume) ?? TRUCKS.at(-1);
  const trips = Math.ceil(counts.loadedVolume / truck.capacityCuFt);
  const legs = 2 * trips - 1;
  const crewSize = counts.heavyCount > 0 ? 4 : counts.loadedVolume > 800 ? 3 : 2;
  const accessPercent = [route.pickup, route.dropoff].reduce((percent, p) => percent
    + R.stairsPercent * (p.elevator ? 0 : p.floor)
    + R.carryPercent * Math.max(0, Math.ceil((p.carryFt - R.includedCarryFt) / R.carryBlockFt)), R.baseAccessPercent);
  const handlingMinutes = Math.ceil(counts.loadedVolume * R.handlingHundredths * accessPercent / (crewSize * 10000));
  const packingMinutes = services.packing ? Math.ceil(counts.rawVolume * R.packingHundredths / (crewSize * 100)) : 0;
  const disassemblyMinutes = services.disassembly ? Math.ceil(counts.disassemblyCount * R.disassemblyPersonMinutes / crewSize) : 0;
  const travelMinutes = Math.ceil(route.distanceTenthsMiles * 60 * legs / (R.speedMph * 10));
  const serviceMinutes = handlingMinutes + packingMinutes + disassemblyMinutes + travelMinutes;
  const billableMinutes = Math.max(R.minimumMinutes, Math.ceil(serviceMinutes / R.billingIncrement) * R.billingIncrement);
  const reasons = [];
  if (trips > R.maximumTrips) reasons.push('oversize_move');
  if (billableMinutes > R.maximumMinutes) reasons.push('duration_exceeded');
  if (counts.heavyCount && [route.pickup, route.dropoff].some(p => p.floor > 0 && !p.elevator)) reasons.push('heavy_stairs');
  const laborCents = crewSize * billableMinutes * R.laborCentsPerMoverMinute;
  const mileageCents = route.distanceTenthsMiles * legs * R.mileageCentsPerTenth;
  const materialsCents = services.packing ? counts.boxCount * R.boxMaterialsCents + counts.nonBoxCount * R.itemMaterialsCents : 0;
  const heavyCents = counts.heavyCount * R.heavyCents;
  return {
    ...base, status: reasons.length ? 'manual' : 'estimated', reasons,
    recommendation: { truckId: truck.id, capacityCuFt: truck.capacityCuFt, crewSize, trips, legs },
    time: { handlingMinutes, packingMinutes, disassemblyMinutes, travelMinutes, serviceMinutes, billableMinutes, minimumApplied: serviceMinutes < R.minimumMinutes },
    costs: reasons.length ? null : { laborCents, truckCents: truck.cents, mileageCents, materialsCents, heavyCents,
      totalCents: laborCents + truck.cents + mileageCents + materialsCents + heavyCents },
  };
}

// Whole-string UI parsing. Empty/partially edited strings stay invalid.
export function parseNumericField(value, max, decimal = false) {
  const text = String(value).trim();
  if (!(decimal ? /^\d+(?:\.\d)?$/ : /^\d+$/).test(text)) return null;
  const number = Number(text);
  if (number > max || !Number.isFinite(number)) return null;
  return decimal ? Math.round(number * 10) : number;
}
