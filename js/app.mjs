import { CATALOG, PRESETS, TRUCKS, LIMITS, RATES as R, REASONS, defaultInput } from './config.mjs';
import { calculateMovingQuote, parseNumericField } from './pricing.mjs';
import { icon } from './icons.mjs';
import { routeState, mountRoute, unmountRoute } from './route.mjs?v=automatic-4';
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const $ = selector => document.querySelector(selector);
const steps = ['Route & access', 'Inventory', 'Services', 'Estimate'];
const data = defaultInput();
const state = {
  step: 0, visited: 0, preset: 'studio', breakdown: false, notice: '',
  fields: { 'pickup-floor': '0', 'pickup-carry': '25', 'dropoff-floor': '0', 'dropoff-carry': '25',
    ...Object.fromEntries(CATALOG.map(i => [`qty-${i.id}`, String(data.inventory[i.id] ?? 0)])) },
  errors: {}, quote: null, requestOpener: null, confirmation: null,
};
const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
const number = n => new Intl.NumberFormat('en-US').format(n);
const duration = minutes => `${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)} hr` : ''}${minutes % 60 ? `${minutes >= 60 ? ' ' : ''}${minutes % 60} min` : ''}` || '0 min';
const plural = (n, singular, multiple = `${singular}s`) => `${n} ${n === 1 ? singular : multiple}`;
const selectedItems = () => CATALOG.filter(i => data.inventory[i.id] > 0);
const disassemblyCount = () => CATALOG.filter(i => i.disassembly).reduce((sum, i) => sum + (parseNumericField(state.fields[`qty-${i.id}`], i.max) ?? 0), 0);
const announce = message => { $('#announcement').textContent = message; };

function field(id, label, unit, hint, max, decimal = false) {
  return `<div class="field"><label for="${id}">${label}</label><div class="input-wrap"><input type="text" inputmode="${decimal ? 'decimal' : 'numeric'}" id="${id}" data-number data-max="${max}" ${decimal ? 'data-decimal' : ''} aria-describedby="${id}-hint ${id}-error" autocomplete="off" spellcheck="false"><span class="input-unit">${unit}</span></div><p class="hint" id="${id}-hint">${hint}</p><p class="field-error" id="${id}-error" hidden></p></div>`;
}
function renderRoute() {
  return `<div class="section-heading"><h2 id="step-heading" tabindex="-1">Route & access</h2><p>Choose your two stops. We’ll calculate the driving distance.</p></div>
    <div class="address-fields">${['pickup', 'dropoff'].map((point, index) => `<div class="address-field"><label for="${point}-address"><span class="stop-marker ${index ? 'destination' : ''}">${index ? 'B' : 'A'}</span>${index ? 'Drop-off address' : 'Pickup address'}</label><div class="address-combobox"><div class="address-search"><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${point}-results" id="${point}-address" maxlength="240" autocomplete="off" placeholder="Street address, city" aria-describedby="${point}-search-status"></div><div class="address-results" id="${point}-results" role="listbox" aria-label="${index ? 'Drop-off' : 'Pickup'} address suggestions" hidden></div></div><p class="hint" id="${point}-search-status" role="status">Type at least 3 characters to see address suggestions.</p></div>`).join('')}</div>
    <div class="map-tools" role="group" aria-label="Choose a map pin"><button type="button" id="pickup-pin" aria-pressed="true">Place pickup A</button><button type="button" id="dropoff-pin" aria-pressed="false">Place drop-off B</button></div>
    <p class="hint" id="map-hint">Search addresses above, or click the map to place the selected stop. Drag a pin to adjust.</p>
    <div id="route-map" class="route-map" aria-label="Moving route map"></div>
    <div class="route-preview"><strong id="route-distance">Driving distance</strong><p id="route-status" role="status"></p><button class="text-button" type="button" id="retry-route" hidden>Try route again</button></div>
    <p class="hint map-provider">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Address suggestions by <a href="https://github.com/komoot/photon" target="_blank" rel="noopener">Photon</a> · Driving routes by <a href="https://project-osrm.org/" target="_blank" rel="noopener">OSRM</a>. Address text is sent to Photon while you type; selected coordinates are sent to OSRM.</p>
    <div class="access-grid">${['pickup', 'dropoff'].map((point, index) => `<fieldset class="access-stop"><legend><span class="stop-marker ${index ? 'destination' : ''}">${index ? 'B' : 'A'}</span>${index ? 'Drop-off' : 'Pickup'}</legend>
<div class="stop-fields">    ${field(`${point}-floor`, 'Floor', '', '0 = Ground floor · Up to 20', LIMITS.floor)}
    ${field(`${point}-carry`, 'Truck-to-door distance', 'ft', `0–${LIMITS.carryFt} ft · First ${R.includedCarryFt} ft included`, LIMITS.carryFt)}</div>    <label class="check-row" for="${point}-elevator"><input type="checkbox" id="${point}-elevator" aria-label="${index ? 'Drop-off' : 'Pickup'} elevator available" aria-describedby="${point}-elevator-hint" ${data.route[point].elevator ? 'checked' : ''} ${data.route[point].floor === 0 ? 'disabled' : ''}><span>Elevator available<span class="hint elevator-hint" id="${point}-elevator-hint">${data.route[point].floor === 0 ? 'Not needed on the ground floor' : 'Replaces stair handling'}</span></span></label>
</fieldset>`).join('')}</div>
    <div class="info-note"><span class="info-icon" aria-hidden="true">i</span><p>A local move, up to 100 mi by road. Stairs and longer walks affect handling time. Driving distance is calculated from your selected stops.</p></div>`;
}
function renderInventory() {
  const categories = [...new Set(CATALOG.map(i => i.category))];
  return `<div class="section-heading"><h2 id="step-heading" tabindex="-1">Your inventory</h2><p>Start with a typical home, then make the list your own.</p></div>
    <div class="preset-options" role="group" aria-label="Inventory presets">${Object.entries(PRESETS).map(([id, p]) => `<button type="button" class="preset" data-preset="${id}" aria-pressed="${state.preset === id}">${icon(id === 'studio' ? 'box' : id === 'one' ? 'armchair' : 'sofa')}<span>${p.name}</span></button>`).join('')}</div>
    <div class="inventory-toolbar"><strong id="inventory-name">${state.preset ? PRESETS[state.preset].name : 'Custom inventory'}</strong><button class="text-button" type="button" data-action="clear">Clear inventory</button></div>
    <div class="inventory-metrics" id="inventory-metrics"></div><p id="inventory-empty" class="field-error" hidden>Add at least one item to get an estimate</p>
    ${categories.map(category => `<section class="catalog-category"><h3>${category}</h3><div class="catalog-grid">${CATALOG.filter(i => i.category === category).map(item => `<div class="item-card" id="card-${item.id}"><div class="item-identity">${icon(item.icon)}<div><label for="qty-${item.id}">${item.name}</label><span class="hint">${item.volume} ft³ each${item.heavy ? ' · Heavy item' : ''}</span></div></div><div class="counter"><button type="button" class="counter-button" data-item="${item.id}" data-delta="-1" aria-label="Remove one ${item.name.toLowerCase()}">−</button><input id="qty-${item.id}" type="text" inputmode="numeric" data-number data-max="${item.max}" aria-describedby="qty-${item.id}-hint qty-${item.id}-error" autocomplete="off"><button type="button" class="counter-button" data-item="${item.id}" data-delta="1" aria-label="Add one ${item.name.toLowerCase()}">+</button></div><span class="sr-only" id="qty-${item.id}-hint">Whole number, 0 to ${item.max}</span><p class="field-error" id="qty-${item.id}-error" hidden></p></div>`).join('')}</div></section>`).join('')}
    <p class="muted model-note">Volumes are sample values. We add ${R.spacePercent - 100}% room for loading, with or without packing service.</p>`;
}
function renderServices() {
  return `<div class="section-heading"><h2 id="step-heading" tabindex="-1">Moving services</h2><p>Choose the support that makes your move easier.</p></div>
    <div class="service-list">
      <label class="service-card" for="packing">${icon('packing')}<span class="service-copy"><strong id="packing-title">Packing service</strong><span>We pack your belongings and bring the materials.</span><span class="hint">Materials: ${money(R.boxMaterialsCents)} per box + ${money(R.itemMaterialsCents)} per other item. Packing time is included in labor.</span></span><input type="checkbox" id="packing" aria-labelledby="packing-title" ${data.services.packing ? 'checked' : ''}></label>
      <label class="service-card ${!disassemblyCount() ? 'unavailable' : ''}" for="disassembly">${icon('tools')}<span class="service-copy"><strong id="disassembly-title">Furniture disassembly & reassembly</strong><span>Take it apart here. Put it back together there.</span><span class="hint">${disassemblyCount() ? `${plural(disassemblyCount(), 'eligible item')} · ${R.disassemblyPersonMinutes} person-minutes per item, both ends included.` : 'Add a bed, wardrobe or dining table to enable this service.'}</span></span><input type="checkbox" id="disassembly" aria-labelledby="disassembly-title" ${data.services.disassembly ? 'checked' : ''} ${!disassemblyCount() ? 'disabled' : ''}></label>
      <div class="service-card automatic">${icon('heavy')}<div class="service-copy"><strong>Heavy item handling</strong><span id="heavy-description"></span><span class="hint">A ${money(R.heavyCents)} handling fee per heavy item, with a 4-person crew.</span></div><span class="small-tag">Automatic</span></div>
    </div><p class="service-notice" id="service-notice" role="status">${state.notice}</p>
    <div class="info-note"><span class="info-icon" aria-hidden="true">i</span><p>Extra work is included in the crew’s billable time. A service may leave the total unchanged when the minimum time still covers it.</p></div>`;
}

function routeSummary(edit = true) {
  return `<section class="review-section"><div class="review-heading"><h3>Route & access</h3>${edit ? '<button class="text-button" data-edit="0" type="button">Edit route</button>' : ''}</div><p class="review-distance">${data.route.distanceTenthsMiles / 10} mi <span class="muted">one way</span></p><div class="review-stops">${['pickup', 'dropoff'].map((p, index) => `<div><span class="stop-marker ${index ? 'destination' : ''}">${index ? 'B' : 'A'}</span><div><strong>${index ? 'Drop-off' : 'Pickup'}</strong><p class="review-address">${escapeHTML(routeState[p]?.name || '')}</p><p>${data.route[p].floor ? `Floor ${data.route[p].floor} · ${data.route[p].elevator ? 'Elevator' : 'Stairs'}` : 'Ground floor'}<br>${data.route[p].carryFt} ft truck-to-door</p></div></div>`).join('')}</div></section>`;
}
function inventorySummary(edit = true) {
  return `<section class="review-section"><div class="review-heading"><h3>Your belongings</h3>${edit ? '<button class="text-button" data-edit="1" type="button">Edit inventory</button>' : ''}</div><ul class="inventory-review">${selectedItems().map(i => `<li><span>${i.name}</span><strong>× ${data.inventory[i.id]}</strong></li>`).join('')}</ul><p class="hint">${number(state.quote.inventory.rawVolume)} ft³ + ${R.spacePercent - 100}% loading room = ${number(state.quote.inventory.loadedVolume)} ft³</p></section>`;
}
function servicesSummary(edit = true) {
  return `<section class="review-section"><div class="review-heading"><h3>Moving support</h3>${edit ? '<button class="text-button" data-edit="2" type="button">Edit services</button>' : ''}</div><p>${data.services.packing ? 'Packing service' : 'Self-packed'}<br>${data.services.disassembly ? 'Furniture disassembly & reassembly' : 'No furniture disassembly'}${state.quote.inventory.heavyCount ? '<br>Heavy item handling included' : ''}</p></section>`;
}
function resourceSummary(q) {
  const truck = TRUCKS.find(t => t.id === q.recommendation.truckId);
  return `<div class="truck-recommendation"><div class="truck-top"><strong>${truck.name}</strong><span class="small-tag">Recommended</span></div><img src="./assets/truck-3d.png" alt="Yellow moving truck" width="300" height="150"><div class="truck-facts"><span>${number(truck.capacityCuFt)} ft³ capacity</span><strong>${plural(q.recommendation.trips, 'trip')}</strong></div></div><div class="resource-facts"><div><span>Crew</span><strong>${plural(q.recommendation.crewSize, 'mover')}</strong></div><div><span>Expected time</span><strong>${duration(q.time.serviceMinutes)}</strong></div><div><span>Billable time</span><strong>${duration(q.time.billableMinutes)}</strong></div></div>`;
}
function timeBreakdown(q) {
  return `<details class="time-details"><summary>How time is calculated</summary><dl class="line-items"><div><dt>Loading & unloading</dt><dd>${duration(q.time.handlingMinutes)}</dd></div>${q.time.packingMinutes ? `<div><dt>Packing</dt><dd>${duration(q.time.packingMinutes)}</dd></div>` : ''}${q.time.disassemblyMinutes ? `<div><dt>Disassembly & reassembly</dt><dd>${duration(q.time.disassemblyMinutes)}</dd></div>` : ''}<div><dt>Travel · ${plural(q.recommendation.legs, 'one-way leg')}</dt><dd>${duration(q.time.travelMinutes)}</dd></div></dl><p class="hint">${q.time.minimumApplied ? `${duration(R.minimumMinutes)} minimum applies. ` : ''}Billable time rounds up to ${R.billingIncrement} minutes. Empty return legs between trips are included; the final return is excluded.</p></details>`;
}
function priceBreakdown(q) {
  if (!q.costs) return '';
  return `<div class="price-breakdown"><h3>Cost breakdown</h3><dl class="line-items"><div><dt>Labor <span>${q.recommendation.crewSize} movers × ${duration(q.time.billableMinutes)}<br>${money(R.laborCentsPerMoverMinute * 60)} / mover / hr</span></dt><dd>${money(q.costs.laborCents)}</dd></div><div><dt>Truck <span>One allocation, all trips</span></dt><dd>${money(q.costs.truckCents)}</dd></div><div><dt>Mileage <span>${data.route.distanceTenthsMiles / 10 * q.recommendation.legs} mi × ${money(R.mileageCentsPerTenth * 10)} / mi</span></dt><dd>${money(q.costs.mileageCents)}</dd></div>${q.costs.materialsCents ? `<div><dt>Packing materials</dt><dd>${money(q.costs.materialsCents)}</dd></div>` : ''}${q.costs.heavyCents ? `<div><dt>Heavy item handling</dt><dd>${money(q.costs.heavyCents)}</dd></div>` : ''}<div class="total-line"><dt>Total estimate</dt><dd>${money(q.costs.totalCents)}</dd></div></dl></div>`;
}
const reasonsList = q => `<ul class="reason-list">${q.reasons.map(reason => `<li>${REASONS[reason]}</li>`).join('')}</ul>`;
function renderEstimate() {
  if (!state.quote || state.quote.status === 'incomplete') return `<h2 id="step-heading" tabindex="-1">Let’s finish the details.</h2><p>Complete the highlighted fields and add at least one item.</p><div class="recovery-actions"><button class="button secondary" data-edit="0">Edit route</button><button class="button secondary" data-edit="1">Edit inventory</button></div>`;
  const q = state.quote;
  return `<div class="section-heading"><h2 id="step-heading" tabindex="-1">${q.status === 'manual' ? 'Some moves need a closer look.' : 'Your move, all laid out.'}</h2><p>${q.status === 'manual' ? 'These details call for a custom quote. Review your move below.' : 'Review the plan. You can go back and change any detail.'}</p></div>${q.status === 'manual' ? `<div class="manual-note"><strong>Custom quote required</strong>${reasonsList(q)}</div>` : ''}${routeSummary()}${inventorySummary()}${servicesSummary()}<div class="info-note"><span class="info-icon" aria-hidden="true">i</span><p>Truck choice is based on volume only. Doorways, weight limits, stairs and elevator dimensions need a real-world check.</p></div>`;
}

function validate() {
  const errors = {};
  if (routeState.status !== 'ready') errors[!routeState.pickup ? 'pickup-address' : !routeState.dropoff ? 'dropoff-address' : 'pickup-address'] = routeState.message;
  else data.route.distanceTenthsMiles = routeState.distance;
  for (const point of ['pickup', 'dropoff']) {
    for (const [suffix, property, max] of [['floor', 'floor', LIMITS.floor], ['carry', 'carryFt', LIMITS.carryFt]]) {
      const id = `${point}-${suffix}`;
      const value = parseNumericField(state.fields[id], max);
      if (value === null) errors[id] = `Enter a whole number from 0 to ${max}.`;
      else data.route[point][property] = value;
    }
    if (!data.route[point].floor) data.route[point].elevator = false;
  }
  for (const item of CATALOG) {
    const value = parseNumericField(state.fields[`qty-${item.id}`], item.max);
    if (value === null) errors[`qty-${item.id}`] = `Enter a whole number from 0 to ${item.max}.`;
    else data.inventory[item.id] = value;
  }
  const inventoryValid = !Object.keys(errors).some(id => id.startsWith('qty-'));
  if (inventoryValid && disassemblyCount() > 0) state.notice = '';
  if (inventoryValid && !disassemblyCount() && data.services.disassembly) {
    data.services.disassembly = false;
    state.notice = 'Furniture disassembly was turned off because no eligible items remain.';
    announce(state.notice);
  }
  state.errors = errors;
  state.quote = Object.keys(errors).length ? null : calculateMovingQuote(data);
  return !Object.keys(errors).length;
}
function updateFields() {
  for (const input of document.querySelectorAll('[data-number]')) {
    // Assign user-entered strings as values, never as HTML attributes.
    if (input.value !== state.fields[input.id]) input.value = state.fields[input.id];
    const error = state.errors[input.id];
    input.setAttribute('aria-invalid', String(Boolean(error)));
    const message = $(`#${input.id}-error`);
    message.textContent = error || ''; message.hidden = !error;
  }
  for (const point of ['pickup', 'dropoff']) {
    const check = $(`#${point}-elevator`);
    if (check) {
      check.disabled = Boolean(state.errors[`${point}-floor`]) || data.route[point].floor === 0;
      check.checked = data.route[point].elevator;
      check.nextElementSibling.querySelector('.elevator-hint').textContent = check.disabled ? 'Not needed on the ground floor' : 'Replaces stair handling';
    }
  }

  for (const button of document.querySelectorAll('[data-delta]')) {
    const item = CATALOG.find(i => i.id === button.dataset.item);
    const value = parseNumericField(state.fields[`qty-${item.id}`], item.max);
    button.disabled = value === null || (button.dataset.delta === '-1' ? value <= 0 : value >= item.max);
  }
  if ($('#inventory-name')) {
    $('#inventory-name').textContent = state.preset ? PRESETS[state.preset].name : 'Custom inventory';
    for (const button of document.querySelectorAll('[data-preset]')) button.setAttribute('aria-pressed', String(button.dataset.preset === state.preset));
    const valid = !Object.keys(state.errors).some(id => id.startsWith('qty-'));
    const raw = valid ? CATALOG.reduce((s, i) => s + data.inventory[i.id] * i.volume, 0) : null;
    const count = valid ? CATALOG.reduce((s, i) => s + data.inventory[i.id], 0) : null;
    $('#inventory-metrics').innerHTML = raw === null ? '<p>Complete the highlighted quantities.</p>' : `<div><strong>${count}</strong><span>${count === 1 ? 'item' : 'items'}</span></div><div><strong>${number(raw)} <small>ft³</small></strong><span>Item volume</span></div><div><strong>${number(Math.ceil(raw * R.spacePercent / 100))} <small>ft³</small></strong><span>With ${R.spacePercent - 100}% room</span></div>`;
    $('#inventory-empty').hidden = raw !== 0;
    for (const i of CATALOG) $(`#card-${i.id}`).classList.toggle('has-items', valid && data.inventory[i.id] > 0);
  }
  if ($('#heavy-description')) {
    const inventoryValid = !Object.keys(state.errors).some(id => id.startsWith('qty-'));
    const heavyCount = CATALOG.filter(i => i.heavy).reduce((sum, i) => sum + data.inventory[i.id], 0);
    $('#heavy-description').textContent = !inventoryValid ? 'Complete your inventory to check heavy item handling.' : heavyCount ? 'Included for your upright piano. Added automatically to your move.' : 'No heavy items in your list. Added automatically if you include an upright piano.';
  }
  if ($('#service-notice')) $('#service-notice').textContent = state.notice;
  const next = $('[data-action="continue"]');
  if (next) next.disabled = state.step === 1 && state.quote?.status === 'incomplete';
}

function renderQuote() {
  const q = state.quote;
  let title = 'Estimated total', total = '', subtext = '';
  if (!q) { title = 'Your estimate'; total = `<h3 class="empty-title">${routeState.status === 'loading' ? 'Finding your route…' : routeState.status !== 'ready' ? 'Let’s map your move.' : 'Complete the highlighted fields'}</h3>`; subtext = routeState.status !== 'ready' ? 'Choose both stops to calculate your distance and estimate.' : 'Your estimate will return as soon as the details are complete.'; }
  else if (q.status === 'incomplete') { title = 'Your estimate'; total = '<h3 class="empty-title">A fresh start.</h3>'; subtext = 'Add at least one item to get an estimate'; }
  else if (q.status === 'manual') { title = 'Your estimate'; total = '<h3 class="manual-title">Custom quote required</h3>'; subtext = 'A closer look will help us plan this move safely.'; }
  else { total = `<p class="price" data-testid="total">${money(q.costs.totalCents)}</p>`; subtext = 'For your move, from start to finish.'; }
  $('#quote').innerHTML = `<div class="quote-heading"><h2>${title}</h2><span class="small-tag">Live estimate</span></div>${total}<p class="quote-subtext">${subtext}</p>${q?.recommendation ? `<button type="button" class="text-button breakdown-toggle" data-action="breakdown" aria-expanded="${state.breakdown}" aria-controls="quote-details">${state.breakdown ? 'Hide breakdown' : 'View breakdown'}</button><div class="quote-details ${state.breakdown ? 'is-open' : ''}" id="quote-details">${q.status === 'manual' ? reasonsList(q) : ''}${resourceSummary(q)}${timeBreakdown(q)}${q.costs ? `<details class="cost-details" ${state.step === 3 ? 'open' : ''}><summary>Cost breakdown</summary>${priceBreakdown(q)}</details>` : ''}<p class="hint estimate-disclaimer">Sample estimate. Taxes and optional coverage are not calculated.</p></div>` : ''}${state.step === 3 && q?.recommendation ? `<button type="button" class="button primary preview-button" data-action="request">${q.status === 'manual' ? 'Preview custom request' : 'Preview request'}</button><p class="hint preview-hint">Just a preview. Nothing is sent.</p>` : ''}`;
}
function renderNavigation() {
  $('#steps').innerHTML = steps.map((step, index) => `<button type="button" class="step ${index === state.step ? 'active' : ''}" data-step="${index}" ${index > state.visited ? 'disabled' : ''} ${index === state.step ? 'aria-current="step"' : ''}><span class="step-label">${index < state.visited && index !== state.step ? '<span aria-hidden="true" class="step-check">✓</span>' : ''}${step}</span><span class="step-state">${index === state.step ? 'Active' : index < state.visited ? 'Completed' : index === state.visited ? 'Opened' : 'Upcoming'}</span></button>`).join('');
}
function render(focus = false) {
  unmountRoute();
  validate(); renderNavigation();
  $('#step-content').innerHTML = [renderRoute, renderInventory, renderServices, renderEstimate][state.step]();
  $('#step-actions').innerHTML = `${state.step > 0 ? '<button type="button" class="button secondary" data-action="back">Back</button>' : '<span class="hint step-caption">Let’s start with the essentials.</span>'}${state.step < 3 ? `<button type="button" class="button primary" data-action="continue">${state.step === 2 ? 'Review estimate' : 'Continue'}</button>` : '<span class="hint">Ready when you are. Preview your demo request.</span>'}`;
  updateFields(); renderQuote();
  if (state.step === 0) mountRoute(update);
  if (focus) { $('#step-heading').focus({ preventScroll: true }); $('.main-panel').scrollIntoView({ behavior: 'instant', block: 'start' }); }
}
function update() {
  const previous = state.quote?.costs?.totalCents;
  const previousNotice = state.notice;
  validate(); updateFields(); renderQuote();
  if (state.notice === previousNotice) announce(state.quote?.costs ? `Estimated total ${money(state.quote.costs.totalCents)}` : !state.quote ? 'Estimate paused. Complete the highlighted fields.' : state.quote.status === 'manual' ? 'Custom quote required.' : 'Add at least one item to get an estimate.');
  return previous;
}
function goToStep(index) { state.step = index; state.visited = Math.max(state.visited, index); render(true); }
function continueStep() {
  validate();
  const currentErrors = Object.keys(state.errors).filter(id => state.step === 0 ? !id.startsWith('qty-') : state.step === 1 ? id.startsWith('qty-') : true);
  if (currentErrors.length) {
    const first = currentErrors[0];
    if (!$(`#${first}`)) goToStep(first.startsWith('qty-') ? 1 : 0);
    updateFields(); $(`#${first}`)?.focus(); announce(state.errors[first]); return;
  }
  if (state.step === 1 && state.quote?.status === 'incomplete') { $('#qty-small_box').focus(); return; }
  goToStep(Math.min(3, state.step + 1));
}

function applyPreset(id) {
  state.preset = id;
  CATALOG.forEach(i => { state.fields[`qty-${i.id}`] = String(id ? PRESETS[id].items[i.id] ?? 0 : 0); });
  render(); announce(id ? `${PRESETS[id].name} inventory applied. Previous quantities replaced.` : 'Inventory cleared. Your route is unchanged.');
}
function confirmInventory(id, opener) {
  if (id && state.preset === id) return;
  const nonempty = CATALOG.some(i => state.fields[`qty-${i.id}`] !== '0');
  if (!nonempty) { applyPreset(id); return; }
  state.confirmation = { id, opener };
  $('#confirm-title').textContent = id ? `Switch to ${PRESETS[id].name}?` : 'Clear your inventory?';
  $('#confirm-copy').textContent = id ? 'This replaces your current list and quantities. Your route and access details stay as they are.' : 'All item quantities will be set to zero. Your route and access details stay as they are.';
  $('#confirm-action').textContent = id ? 'Replace inventory' : 'Clear inventory';
  $('#confirm-dialog').showModal();
}
$('#confirm-dialog').addEventListener('close', () => {
  if (!state.confirmation) return;
  const { id, opener } = state.confirmation;
  state.confirmation = null;
  if ($('#confirm-dialog').returnValue === 'confirm') applyPreset(id);
  if (opener?.isConnected) opener.focus();
  else (id ? $(`[data-preset="${id}"]`) : $('[data-action="clear"]'))?.focus();
  $('#confirm-dialog').returnValue = '';
});

function openRequest(opener) {
  if (!state.quote?.recommendation) return;
  state.requestOpener = opener;
  $('#request-content').innerHTML = `<h2 id="request-title">Your move starts with a hello.</h2><p class="muted">${TRUCKS.find(t => t.id === state.quote.recommendation.truckId).name} · ${plural(state.quote.recommendation.crewSize, 'mover')} · ${state.quote.status === 'manual' ? 'Custom quote required' : money(state.quote.costs.totalCents)}</p><p class="demo-disclosure">Demo form. Your details will not be sent.</p><form method="dialog" id="contact-form"><div class="field"><label for="contact-name">Name</label><input id="contact-name" name="name" type="text" required maxlength="80" autocomplete="off" aria-describedby="contact-name-error"><p class="field-error" id="contact-name-error" hidden></p></div><div class="field"><label for="contact-email">Email</label><input id="contact-email" name="email" type="email" required maxlength="254" autocomplete="off" aria-describedby="contact-email-error"><p class="field-error" id="contact-email-error" hidden></p></div><button class="button primary wide" type="submit">Show local preview</button></form><div id="local-preview" hidden></div>`;
  $('#request-dialog').showModal();
  $('#contact-name').focus();
}
function showRequestPreview(event) {
  event.preventDefault();
  const form = $('#contact-form');
  const name = $('#contact-name');
  const email = $('#contact-email');
  name.setCustomValidity(!name.value.trim() ? 'Enter your name.' : name.value.trim().length > 80 ? 'Use 80 characters or fewer.' : '');
  email.setCustomValidity(email.value.length > 254 ? 'Use an email address of 254 characters or fewer.' : '');
  if (!form.reportValidity()) return;
  const q = state.quote;
  const preview = $('#local-preview');
  preview.innerHTML = `<div class="preview-contact"><h3>Contact details</h3><p id="preview-name"></p><p id="preview-email"></p></div><div class="preview-status"><span>${q.status === 'manual' ? 'Custom quote required' : 'Estimated total'}</span>${q.costs ? `<strong>${money(q.costs.totalCents)}</strong>` : reasonsList(q)}</div>${routeSummary(false)}${inventorySummary(false)}${servicesSummary(false)}${resourceSummary(q)}${timeBreakdown(q)}${priceBreakdown(q)}<p class="demo-disclosure">Demo only. No request has been sent.</p><div class="dialog-actions"><button class="button secondary" type="button" data-action="edit-contacts">Edit contacts</button><button class="button primary" type="button" data-action="close-request">Back to calculator</button></div>`;
  $('#preview-name').textContent = name.value.trim();
  $('#preview-email').textContent = email.value;
  form.hidden = true; preview.hidden = false;
  $('#request-title').textContent = 'Your local request preview.';
  $('#request-title').tabIndex = -1; $('#request-title').focus();
}
$('#request-dialog').addEventListener('close', () => {
  $('#request-content').replaceChildren();
  if (state.requestOpener?.isConnected) state.requestOpener.focus();
  else $('[data-action="request"]')?.focus();
  state.requestOpener = null;
});
$('#close-request').addEventListener('click', () => $('#request-dialog').close());
// Keep Tab within the native modal, including browsers that otherwise let it
// move to their toolbar at the start/end of the dialog's focus sequence.
for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), summary, a[href], [tabindex="0"]')]
    .filter(element => element.getClientRects().length > 0);
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});
document.addEventListener('submit', event => { if (event.target.id === 'contact-form') showRequestPreview(event); });
document.addEventListener('invalid', event => {
  if (!['contact-name', 'contact-email'].includes(event.target.id)) return;
  const input = event.target;
  input.setAttribute('aria-invalid', 'true');
  $(`#${input.id}-error`).textContent = input.id === 'contact-name' ? 'Enter your name (1–80 characters).' : 'Enter a valid email address (up to 254 characters).';
  $(`#${input.id}-error`).hidden = false;
}, true);
document.addEventListener('input', event => {
  const input = event.target;
  if (input.matches('[data-number]')) {
    state.fields[input.id] = input.value;
    if (input.id.startsWith('qty-')) state.preset = null;
    update();
  } else if (input.matches('#contact-name, #contact-email')) {
    input.setCustomValidity(''); input.removeAttribute('aria-invalid');
    $(`#${input.id}-error`).hidden = true;
  }
});
document.addEventListener('change', event => {
  const id = event.target.id;
  if (id.endsWith('-elevator')) { data.route[id.split('-')[0]].elevator = event.target.checked; update(); }
  if (id === 'packing' || id === 'disassembly') { data.services[id] = event.target.checked; update(); }
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.step !== undefined) goToStep(Number(button.dataset.step));
  if (button.dataset.edit !== undefined) goToStep(Number(button.dataset.edit));
  if (button.dataset.preset) confirmInventory(button.dataset.preset, button);
  if (button.dataset.delta) {
    const id = `qty-${button.dataset.item}`;
    state.fields[id] = String(Number(state.fields[id]) + Number(button.dataset.delta));
    $(`#${id}`).value = state.fields[id]; state.preset = null; update();
    // At a boundary the button is disabled; move focus to the quantity, not the document.
    if (button.disabled) $(`#${id}`).focus();
  }
  switch (button.dataset.action) {
    case 'continue': continueStep(); break;
    case 'back': goToStep(state.step - 1); break;
    case 'clear': confirmInventory(null, button); break;
    case 'breakdown': state.breakdown = !state.breakdown; button.setAttribute('aria-expanded', String(state.breakdown)); button.textContent = state.breakdown ? 'Hide breakdown' : 'View breakdown'; $('#quote-details').classList.toggle('is-open', state.breakdown); break;
    case 'request': openRequest(button); break;
    case 'close-request': $('#request-dialog').close(); break;
    case 'edit-contacts': $('#local-preview').hidden = true; $('#local-preview').replaceChildren(); $('#contact-form').hidden = false; $('#request-title').textContent = 'Your move starts with a hello.'; $('#contact-name').focus(); break;
  }
});
render();
