export const SEARCH_URL = 'https://photon.komoot.io/api/';
const text = value => typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
const unique = parts => [...new Set(parts.filter(Boolean))];

export function parseAddresses(payload) {
  if (!Array.isArray(payload?.features)) throw new Error('Unexpected search response. Try again.');
  const seen = new Set(), matches = [];
  for (const feature of payload.features) {
    if (!Array.isArray(feature?.geometry?.coordinates)) continue;
    const [lng, lat] = feature.geometry.coordinates;
    if (feature?.geometry?.type !== 'Point' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const p = feature.properties || {};
    const street = [text(p.housenumber), text(p.street)].filter(Boolean).join(' ');
    const city = text(p.city) || text(p.town) || text(p.village) || text(p.district);
    const title = text(p.name) || street || city;
    if (!title) continue;
    const parts = unique([street, [text(p.postcode), city].filter(Boolean).join(' '), text(p.state) !== city ? text(p.state) : '', text(p.country)]).filter(part => part !== title);
    const name = [title, ...parts].join(', '), key = `${lat},${lng}:${name}`;
    if (seen.has(key)) continue;
    seen.add(key); matches.push({ lat, lng, name, title, detail: parts.join(', ') });
    if (matches.length === 5) break;
  }
  return matches;
}

export function createAddressSearch(fetcher = (...args) => fetch(...args)) {
  const cache = new Map();
  return async function search(query, signal) {
    const normalized = query.trim().replace(/\s+/g, ' '), key = normalized.toLowerCase();
    if (normalized.length < 3) return [];
    if (cache.has(key)) return cache.get(key);
    const response = await fetcher(`${SEARCH_URL}?q=${encodeURIComponent(normalized)}&limit=5&lang=en`, { signal, credentials: 'omit' });
    if (!response.ok) throw new Error('Address search is unavailable. Press Enter to retry, or place a map pin.');
    const matches = parseAddresses(await response.json());
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, matches);
    return matches;
  };
}
