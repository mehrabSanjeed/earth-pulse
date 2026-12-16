// Live address lookup for the Land module via OpenStreetMap Nominatim.
// Enforces Nominatim's usage policy: valid User-Agent, 4-decimal coordinate caching,
// in-flight deduplication, and at most 1 outgoing request per second across the server.

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse'
const USER_AGENT = 'earth-pulse/land 1.0'
const ATTRIBUTION = '© OpenStreetMap contributors'
const DEFAULT_MIN_INTERVAL_MS = 1100
const DEFAULT_CACHE_TTL_MS = 60 * 60 * 1000
const DEFAULT_MAX_ENTRIES = 500
const REQUEST_TIMEOUT_MS = 10000

function numberBetween(value, min, max) {
  if (typeof value !== 'string' || value.trim() === '') return null
  const number = Number(value)
  return Number.isFinite(number) && number >= min && number <= max ? number : null
}

/** Round coordinate to 4 decimal places (~11 m) for cache sharing. */
export function roundCoord(value) {
  const rounded = Number(value).toFixed(4)
  return rounded === '-0.0000' ? '0.0000' : rounded
}

/** Extract a clean address summary from Nominatim's jsonv2 payload. */
export function formatAddressPayload(data) {
  if (!data || data.error) {
    return { address: '', locality: '', country: '', attribution: ATTRIBUTION }
  }
  const parts = data.address ?? {}
  const locality =
    parts.neighbourhood ||
    parts.suburb ||
    parts.city_district ||
    parts.city ||
    parts.town ||
    parts.village ||
    parts.state ||
    ''
  return {
    address: typeof data.display_name === 'string' ? data.display_name : '',
    locality,
    country: typeof parts.country === 'string' ? parts.country : '',
    attribution: ATTRIBUTION,
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Creates a cached, globally rate-limited reverse geocoder.
 * Exported as a factory so tests can inject a mock fetch and fast interval.
 */
export function createAddressLookup({
  fetchImpl = globalThis.fetch,
  minIntervalMs = DEFAULT_MIN_INTERVAL_MS,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
} = {}) {
  const cache = new Map() // "lat,lon" -> { expires, promise }
  let queue = Promise.resolve()
  let lastRequestAt = 0

  function scheduleFetch(url) {
    const task = queue.then(async () => {
      const elapsed = Date.now() - lastRequestAt
      if (lastRequestAt > 0 && elapsed < minIntervalMs) {
        await wait(minIntervalMs - elapsed)
      }
      lastRequestAt = Date.now()
      const response = await fetchImpl(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!response.ok) throw new Error(`Nominatim returned ${response.status}`)
      const data = await response.json()
      return formatAddressPayload(data)
    })
    // Keep the queue alive even if a single upstream lookup fails.
    queue = task.catch(() => {})
    return task
  }

  return function lookup(lat, lon) {
    const roundedLat = roundCoord(lat)
    const roundedLon = roundCoord(lon)
    const key = `${roundedLat},${roundedLon}`
    const now = Date.now()

    const cached = cache.get(key)
    if (cached && now < cached.expires) {
      return cached.promise
    }
    cache.delete(key)

    const params = new URLSearchParams({
      format: 'jsonv2',
      lat: roundedLat,
      lon: roundedLon,
    })
    const promise = scheduleFetch(`${NOMINATIM_URL}?${params}`)
    promise.catch(() => {
      // Do not cache transient upstream failures.
      if (cache.get(key)?.promise === promise) cache.delete(key)
    })

    if (cache.size >= maxEntries) {
      cache.delete(cache.keys().next().value)
    }
    cache.set(key, { expires: now + cacheTtlMs, promise })
    return promise
  }
}

const lookupAddress = createAddressLookup()

export async function getAddress(req, res) {
  const lat = numberBetween(req.query.lat, -90, 90)
  const lon = numberBetween(req.query.lon, -180, 180)
  if (lat === null || lon === null) {
    return res.status(400).json({ error: 'Give valid lat and lon coordinates' })
  }

  try {
    const payload = await lookupAddress(lat, lon)
    res.json(payload)
  } catch (error) {
    console.warn(`Address lookup failed: ${error.message}`)
    res.status(502).json({ error: 'Address lookup is not answering' })
  }
}
