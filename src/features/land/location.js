// Pure helpers for the Land module's live location, accuracy circle, and formatting.
// Kept free of React/DOM imports so Node's built-in test runner can test it directly.

export const EMPTY_GEOJSON = { type: 'FeatureCollection', features: [] }
export const ADDRESS_REFRESH_METRES = 50
export const MIN_ACCURACY_METRES = 1000
export const MAX_ACCURACY_METRES = 2000
const EARTH_RADIUS_M = 6371000

/** Clamp location accuracy to ±1–2 km so the circle stays readable on the map. */
export function clampAccuracy(metres) {
  if (metres == null || !Number.isFinite(metres)) return MIN_ACCURACY_METRES
  return Math.min(MAX_ACCURACY_METRES, Math.max(MIN_ACCURACY_METRES, metres))
}

/**
 * GeoJSON Polygon approximating a circle of `metres` radius on the ground
 * around `[lng, lat]`, so it scales naturally with map zoom.
 */
export function groundCircle([lng, lat], metres, steps = 64) {
  const radius = Math.max(1, Number.isFinite(metres) ? metres : 1)
  const cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180))
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * 2 * Math.PI
    return [
      lng + (radius * Math.cos(angle)) / (111320 * cosLat),
      lat + (radius * Math.sin(angle)) / 110540,
    ]
  })
  return { type: 'Polygon', coordinates: [ring] }
}

/** Great-circle distance in metres between two `[lng, lat]` points. */
export function distanceMetres([lng1, lat1], [lng2, lat2]) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Only re-query reverse geocoding once the user has moved at least `minMetres`
 * (default 50 m), respecting Nominatim's rate/caching policy.
 */
export function shouldRefreshAddress(lastLngLat, nextLngLat, minMetres = ADDRESS_REFRESH_METRES) {
  if (!nextLngLat) return false
  if (!lastLngLat) return true
  return distanceMetres(lastLngLat, nextLngLat) >= minMetres
}

/** Build the GeoJSON FeatureCollection with accuracy circle + user marker point. */
export function buildLocationGeoJson(position) {
  if (!position?.lngLat) return EMPTY_GEOJSON
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: groundCircle(position.lngLat, clampAccuracy(position.accuracy)),
        properties: { kind: 'accuracy' },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: position.lngLat },
        properties: { kind: 'marker' },
      },
    ],
  }
}

export function formatCoord(value, axis) {
  if (value == null || !Number.isFinite(value)) return { number: '—', hemisphere: '' }
  const hemisphere = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W'
  return { number: `${Math.abs(value).toFixed(4)}°`, hemisphere }
}

export function formatAccuracy(metres) {
  if (metres == null || !Number.isFinite(metres)) return '—'
  if (metres >= 1000) return `±${(metres / 1000).toFixed(1)} km`
  return `±${Math.round(metres)} m`
}

export function formatSpeed(speedMps) {
  if (speedMps == null || !Number.isFinite(speedMps) || speedMps < 0) return '—'
  return `${Math.round(speedMps * 3.6).toLocaleString()} km/h`
}

export function formatHeading(heading) {
  if (heading == null || !Number.isFinite(heading)) return '—'
  return `${Math.round(heading)}°`
}

export function geolocationErrorMessage(error) {
  switch (error?.code) {
    case 1:
      return 'Allow location access in your browser to see where you are'
    case 2:
      return 'Your device could not determine its current position'
    case 3:
      return 'Location request timed out — try again'
    default:
      return 'Location access is unavailable'
  }
}
