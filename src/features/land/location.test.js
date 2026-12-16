// Unit tests for Land location, accuracy circle, distance threshold, and formatting.
// Run from project root: node --test "src/features/land/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildLocationGeoJson,
  clampAccuracy,
  distanceMetres,
  formatAccuracy,
  formatCoord,
  formatHeading,
  formatSpeed,
  geolocationErrorMessage,
  groundCircle,
  shouldRefreshAddress,
} from './location.js'

test('groundCircle returns a closed 65-point polygon around the user position', () => {
  const poly = groundCircle([90.4125, 23.8103], 100)
  assert.equal(poly.type, 'Polygon')
  const ring = poly.coordinates[0]
  assert.equal(ring.length, 65)
  assert.deepEqual(ring[0], ring[ring.length - 1])
  // Radius 100m at lat ~23.8 should shift east by ~0.00098 deg.
  assert.ok(ring[0][0] > 90.4125)
  assert.ok(Math.abs(ring[0][1] - 23.8103) < 1e-9)
})

test('groundCircle clamps zero/invalid radius to at least 1 metre', () => {
  const poly = groundCircle([0, 0], 0)
  assert.ok(poly.coordinates[0][0][0] > 0)
})

test('distanceMetres computes haversine distance accurately', () => {
  // ~111.19 km per degree of latitude
  const d = distanceMetres([90.4, 23.0], [90.4, 24.0])
  assert.ok(d > 111000 && d < 111400)
  assert.equal(distanceMetres([90.4, 23.8], [90.4, 23.8]), 0)
})

test('shouldRefreshAddress refreshes on first fix or after moving >= 50 metres', () => {
  const origin = [90.4125, 23.8103]
  assert.equal(shouldRefreshAddress(null, origin), true)
  assert.equal(shouldRefreshAddress(origin, null), false)

  // ~10m north -> skip
  assert.equal(shouldRefreshAddress(origin, [90.4125, 23.81039]), false)
  // ~80m north -> refresh
  assert.equal(shouldRefreshAddress(origin, [90.4125, 23.81102]), true)
})

test('clampAccuracy keeps accuracy between 1 km and 2 km', () => {
  assert.equal(clampAccuracy(25), 1000)
  assert.equal(clampAccuracy(1500), 1500)
  assert.equal(clampAccuracy(12000), 2000)
  assert.equal(clampAccuracy(null), 1000)
})

test('buildLocationGeoJson produces accuracy Polygon and marker Point', () => {
  const empty = buildLocationGeoJson(null)
  assert.equal(empty.features.length, 0)

  const fc = buildLocationGeoJson({ lngLat: [90.4125, 23.8103], accuracy: 1500 })
  assert.equal(fc.features.length, 2)
  assert.equal(fc.features[0].geometry.type, 'Polygon')
  assert.equal(fc.features[1].geometry.type, 'Point')
  assert.deepEqual(fc.features[1].geometry.coordinates, [90.4125, 23.8103])
})

test('formatters handle valid and missing telemetry values', () => {
  assert.deepEqual(formatCoord(23.8103, 'lat'), { number: '23.8103°', hemisphere: 'N' })
  assert.deepEqual(formatCoord(-73.9857, 'lng'), { number: '73.9857°', hemisphere: 'W' })
  assert.deepEqual(formatCoord(null, 'lat'), { number: '—', hemisphere: '' })

  assert.equal(formatAccuracy(18.4), '±18 m')
  assert.equal(formatAccuracy(1520), '±1.5 km')
  assert.equal(formatAccuracy(null), '—')

  assert.equal(formatSpeed(10), '36 km/h')
  assert.equal(formatSpeed(null), '—')

  assert.equal(formatHeading(184.6), '185°')
  assert.equal(formatHeading(null), '—')
})

test('geolocationErrorMessage gives readable error notices', () => {
  assert.match(geolocationErrorMessage({ code: 1 }), /Allow location access/i)
  assert.match(geolocationErrorMessage({ code: 2 }), /could not determine/i)
  assert.match(geolocationErrorMessage({ code: 3 }), /timed out/i)
})
