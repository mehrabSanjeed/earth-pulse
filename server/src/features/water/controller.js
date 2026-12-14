const AIS_API = 'https://ais.openwaters.io/v1'
const USER_AGENT = 'EarthPulse/1.0 (https://github.com/sajirhtml/earth-pulse)'
const CACHE_MS = 10000
const areaCache = new Map()

function parseBounds(value) {
  if (typeof value !== 'string') return null
  const bounds = value.split(',').map(Number)
  if (bounds.length !== 4 || bounds.some((number) => !Number.isFinite(number))) return null
  const [south, west, north, east] = bounds
  if (south < -90 || north > 90 || south >= north || west < -180 || east > 180 || west >= east) return null
  if ((north - south) * (east - west) > 100.1) return null
  return bounds.map((number) => number.toFixed(3))
}

async function requestJson(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/geo+json, application/json' },
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw new Error(`Open Waters returned ${response.status}`)
  return response.json()
}

async function vesselsInArea(bounds) {
  const [south, west, north, east] = bounds
  const key = bounds.join(',')
  for (const [cachedKey, entry] of areaCache) {
    if (entry.expires <= Date.now()) areaCache.delete(cachedKey)
  }
  const cached = areaCache.get(key)
  if (cached && cached.expires > Date.now()) return cached.promise

  const url = new URL(`${AIS_API}/vessels`)
  url.searchParams.set('bbox', `${south},${west},${north},${east}`)
  url.searchParams.set('max_age_moving', '30m')
  url.searchParams.set('kind', 'vessel')
  const promise = requestJson(url).catch((error) => {
    areaCache.delete(key)
    throw error
  })
  areaCache.set(key, { expires: Date.now() + CACHE_MS, promise })
  return promise
}

export async function listVessels(req, res) {
  const bounds = parseBounds(req.query.bbox)
  if (!bounds) {
    return res.status(400).json({ error: 'bbox must be south,west,north,east and cover at most 100 square degrees' })
  }
  try {
    res.json(await vesselsInArea(bounds))
  } catch (error) {
    console.warn(`AIS area feed failed: ${error.message}`)
    res.status(502).json({ error: 'The AIS service is not answering' })
  }
}

export async function getVessel(req, res) {
  const mmsi = req.params.mmsi
  if (!/^\d{9}$/.test(mmsi)) return res.status(400).json({ error: 'MMSI must be nine digits' })
  try {
    res.json(await requestJson(`${AIS_API}/vessels/${mmsi}`))
  } catch (error) {
    console.warn(`AIS vessel details failed: ${error.message}`)
    res.status(502).json({ error: 'Vessel details are not answering' })
  }
}
