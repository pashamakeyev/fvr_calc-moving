import { SEARCH_URL, createAddressSearch } from './address-search.mjs?v=4';

// Public services are configurable here; no API key or address persistence.
export const PROVIDERS = Object.freeze({ search: SEARCH_URL, route: 'https://router.project-osrm.org/route/v1/driving/', tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' });
export const routeState = { pickup: null, dropoff: null, text: { pickup: '', dropoff: '' }, status: 'empty', message: 'Search for both addresses, or place A and B on the map.', distance: null, geometry: null, active: 'pickup' };
export function parseRoute(payload) {
  const r = payload?.routes?.[0];
  if (payload?.code !== 'Ok' || !Number.isFinite(r?.distance) || r.distance < 0 || !Array.isArray(r?.geometry?.coordinates) || r.geometry.coordinates.length < 2 || !r.geometry.coordinates.every(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) throw new Error('No driving route found. Try points on accessible roads.');
  // The pricing model uses tenths of a mile, rounded only once here.
  const distance = Math.round(r.distance / 160.9344);
  if (distance > 1000) throw new Error('This local-move calculator supports driving routes up to 100 mi. Choose closer stops.');
  return { distance, geometry: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]) };
}
let map, line, markers = {}, changed = () => {}, routeRequest, revision = 0;
const searchRevision = { pickup: 0, dropoff: 0 };
const searchTimers = {}, searchRequests = {}, suggestions = {}, activeOption = {};
const findAddresses = createAddressSearch();
const el = id => document.getElementById(id);
const labels = { pickup: 'Pickup', dropoff: 'Drop-off' };
function sync() {
  if (!el('route-status')) return;
  el('route-status').textContent = routeState.message;
  el('route-status').classList.toggle('route-failed', routeState.status === 'error');
  el('route-distance').textContent = routeState.status === 'ready' ? `${routeState.distance / 10} mi one way` : 'Driving distance';
  el('retry-route').hidden = routeState.status !== 'error' || !routeState.pickup || !routeState.dropoff;
  for (const p of ['pickup', 'dropoff']) {
    el(`${p}-pin`).setAttribute('aria-pressed', String(routeState.active === p));
    el(`${p}-address`).setAttribute('aria-invalid', String(Boolean(routeState.text[p] && !routeState[p] && document.activeElement !== el(`${p}-address`))));
    if (el(`${p}-address`).value !== routeState.text[p]) el(`${p}-address`).value = routeState.text[p];
  }
}
function invalidate() {
  revision++; routeRequest?.abort();
  routeState.status = 'empty'; routeState.distance = null; routeState.geometry = null;
  routeState.message = 'Choose both stops to calculate the driving route.';
  if (line && map) { map.removeLayer(line); line = null; }
  sync(); changed();
}
function draw(fit = false) {
  if (!map) return;
  for (const p of ['pickup', 'dropoff']) {
    if (markers[p]) { map.removeLayer(markers[p]); delete markers[p]; }
    const stop = routeState[p];
    if (stop) {
      markers[p] = L.marker([stop.lat, stop.lng], { draggable: true, title: `${labels[p]} — drag to adjust`, alt: `${labels[p]} map pin`, icon: L.divIcon({ className: 'route-pin', html: `<span class="${p}">${p === 'pickup' ? 'A' : 'B'}</span>`, iconSize: [36, 44], iconAnchor: [18, 40] }) }).addTo(map);
      markers[p].on('dragend', e => { const pos = e.target.getLatLng(); choose(p, { lat: pos.lat, lng: pos.lng, name: `Map pin · ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` }); });
    }
  }
  if (line) { map.removeLayer(line); line = null; }
  if (routeState.geometry) line = L.polyline(routeState.geometry, { color: '#b18a00', weight: 5, opacity: .9 }).addTo(map);
  const coords = ['pickup', 'dropoff'].filter(p => routeState[p]).map(p => [routeState[p].lat, routeState[p].lng]);
  if (fit && coords.length) map.fitBounds(line ? line.getBounds() : L.latLngBounds(coords), { padding: [35, 35], maxZoom: 15 });
}
async function calculate() {
  if (!routeState.pickup || !routeState.dropoff) return;
  const token = ++revision;
  routeRequest?.abort(); routeRequest = new AbortController();
  const controller = routeRequest, timer = setTimeout(() => controller.abort(), 15000);
  routeState.status = 'loading'; routeState.message = 'Calculating your driving route…'; sync(); changed();
  const a = routeState.pickup, b = routeState.dropoff;
  try {
    const response = await fetch(`${PROVIDERS.route}${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson&alternatives=false&steps=false`, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) throw new Error('Routing service is unavailable. Try again in a moment.');
    const result = parseRoute(await response.json());
    if (token !== revision) return;
    Object.assign(routeState, result, { status: 'ready', message: 'Driving route calculated · distance updates your estimate automatically.' });
    draw(true);
  } catch (error) {
    if (token !== revision) return;
    routeState.status = 'error'; routeState.distance = null; routeState.geometry = null;
    routeState.message = error.name === 'AbortError' ? 'The route request timed out. Check your connection and try again.' : error.message;
  } finally { clearTimeout(timer); if (token === revision) { sync(); changed(); } }
}
function choose(point, stop) {
  closeSuggestions(point);
  routeState[point] = stop; routeState.text[point] = stop.name;
  routeState.active = point === 'pickup' && !routeState.dropoff ? 'dropoff' : point;
  el(`${point}-results`)?.replaceChildren();
  if (el(`${point}-search-status`)) el(`${point}-search-status`).textContent = 'Stop selected. You can drag its map pin to adjust.';
  invalidate(); draw(true); calculate();
}
function closeSuggestions(point) {
  clearTimeout(searchTimers[point]); searchRequests[point]?.abort(); searchRevision[point]++;
  suggestions[point] = []; activeOption[point] = -1;
  const input = el(`${point}-address`), results = el(`${point}-results`);
  input?.setAttribute('aria-expanded', 'false'); input?.removeAttribute('aria-activedescendant');
  input?.setAttribute('aria-busy', 'false');
  if (results) { results.hidden = true; results.replaceChildren(); }
}
function highlight(point, index) {
  const matches = suggestions[point] || [];
  if (!matches.length) return;
  activeOption[point] = (index + matches.length) % matches.length;
  const results = el(`${point}-results`);
  [...results.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === activeOption[point])));
  const option = results.children[activeOption[point]];
  el(`${point}-address`).setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}
async function search(point) {
  clearTimeout(searchTimers[point]); searchRequests[point]?.abort();
  const query = routeState.text[point].trim(), input = el(`${point}-address`), status = el(`${point}-search-status`), results = el(`${point}-results`);
  const token = ++searchRevision[point];
  if (query.length < 3) { closeSuggestions(point); status.textContent = 'Type at least 3 characters to see address suggestions.'; return; }
  const controller = new AbortController(); searchRequests[point] = controller;
  const timeout = setTimeout(() => controller.abort('timeout'), 12000);
  input.setAttribute('aria-busy', 'true'); status.textContent = 'Finding matching addresses…';
  try {
    const matches = await findAddresses(query, controller.signal);
    if (token !== searchRevision[point] || !input.isConnected || document.activeElement !== input) return;
    results.replaceChildren(); suggestions[point] = matches; activeOption[point] = -1;
    status.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'suggestion' : 'suggestions'}. Use ↑ and ↓, then Enter to select.` : 'No matches. Add the city or postcode, or place a map pin.';
    for (const [index, match] of matches.entries()) {
      const option = document.createElement('div'); option.id = `${point}-option-${index}`; option.className = 'address-result'; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
      const title = document.createElement('strong'); title.textContent = match.title; option.append(title);
      if (match.detail) { const detail = document.createElement('span'); detail.textContent = match.detail; option.append(detail); }
      option.addEventListener('pointerdown', e => e.preventDefault());
      option.addEventListener('click', () => { choose(point, match); input.focus(); }); results.append(option);
    }
    results.hidden = !matches.length; input.setAttribute('aria-expanded', String(Boolean(matches.length)));
  } catch (error) {
    if (token !== searchRevision[point] || !input.isConnected) return;
    results.hidden = true; input.setAttribute('aria-expanded', 'false');
    status.textContent = controller.signal.aborted ? 'Address search timed out. Press Enter to retry, or use the map.' : error.message;
  } finally { clearTimeout(timeout); if (token === searchRevision[point] && input.isConnected) input.setAttribute('aria-busy', 'false'); }
}
function scheduleSearch(point) {
  const input = el(`${point}-address`);
  closeSuggestions(point);
  el(`${point}-search-status`).textContent = input.value.trim().length < 3 ? 'Type at least 3 characters to see address suggestions.' : 'Suggestions will appear as you type…';
  if (input.value.trim().length >= 3) searchTimers[point] = setTimeout(() => search(point), 500);
}
export function unmountRoute() {
  for (const point of ['pickup', 'dropoff']) closeSuggestions(point);
  if (map) map.remove(); map = null; markers = {}; line = null;
}
export function mountRoute(onChange) {
  changed = onChange;
  for (const point of ['pickup', 'dropoff']) {
    const input = el(`${point}-address`);
    el(`${point}-search-status`).textContent = routeState[point] ? 'Stop selected. You can drag its map pin to adjust.' : 'Type at least 3 characters to see address suggestions.';
    input.addEventListener('focus', () => { routeState.active = point; sync(); if (input.value.trim().length >= 3 && !routeState[point]) scheduleSearch(point); });
    input.addEventListener('input', e => {
      routeState.text[point] = input.value; routeState[point] = null;
      closeSuggestions(point); invalidate(); draw();
      if (!e.isComposing) scheduleSearch(point);
    });
    input.addEventListener('compositionend', () => scheduleSearch(point));
    input.addEventListener('blur', () => {
      closeSuggestions(point);
      input.setAttribute('aria-invalid', String(Boolean(routeState.text[point] && !routeState[point])));
      el(`${point}-search-status`).textContent = routeState[point] ? 'Stop selected. You can drag its map pin to adjust.' : input.value.trim() ? 'Select an address suggestion to confirm this stop.' : 'Type at least 3 characters to see address suggestions.';
    });
    input.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); closeSuggestions(point); el(`${point}-search-status`).textContent = 'Suggestions closed. Keep typing to search again.'; }
      else if (['ArrowDown', 'ArrowUp'].includes(e.key) && suggestions[point]?.length) {
        e.preventDefault(); highlight(point, activeOption[point] === -1 ? e.key === 'ArrowDown' ? 0 : suggestions[point].length - 1 : activeOption[point] + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const match = suggestions[point]?.[activeOption[point] < 0 ? 0 : activeOption[point]];
        if (match) choose(point, match); else search(point);
      }
    });
    el(`${point}-pin`).addEventListener('click', () => { routeState.active = point; sync(); el('map-hint').textContent = `Click the map to place ${labels[point].toLowerCase()} ${point === 'pickup' ? 'A' : 'B'}.`; });
  }
  el('retry-route').addEventListener('click', calculate);
  sync();
  if (!globalThis.L) { el('route-map').textContent = 'The map could not load. Reload the page to try again.'; return; }
  map = L.map('route-map', { scrollWheelZoom: false }).setView([40.73, -73.99], 11);
  const tile = L.tileLayer(PROVIDERS.tiles, { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>' }).addTo(map);
  tile.on('tileerror', () => { if (el('map-hint')) el('map-hint').textContent = 'Some map tiles could not load. You can still search addresses and calculate a route.'; });
  map.on('click', e => choose(routeState.active, { lat: e.latlng.lat, lng: e.latlng.lng, name: `Map pin · ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}` }));
  draw(true);
}
