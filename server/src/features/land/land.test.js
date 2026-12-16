// Unit tests for Land server reverse-geocoding controller (no database required).
// Run from project root: node --test "server/src/features/land/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAddressLookup, formatAddressPayload, getAddress, roundCoord } from './controller.js'

function mockRes() {
  const res = { statusCode: 200, body: null }
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (payload) => {
    res.body = payload
    return res
  }
  return res
}

test('roundCoord rounds to 4 decimal places and normalizes negative zero', () => {
  assert.equal(roundCoord(23.81034), '23.8103')
  assert.equal(roundCoord(-0.00001), '0.0000')
})

test('formatAddressPayload extracts display_name, locality, country, and OSM attribution', () => {
  const payload = formatAddressPayload({
    display_name: 'Banani, Dhaka, Bangladesh',
    address: { suburb: 'Banani', city: 'Dhaka', country: 'Bangladesh' },
  })
  assert.deepEqual(payload, {
    address: 'Banani, Dhaka, Bangladesh',
    locality: 'Banani',
    country: 'Bangladesh',
    attribution: '© OpenStreetMap contributors',
  })

  assert.deepEqual(formatAddressPayload({ error: 'Unable to geocode' }), {
    address: '',
    locality: '',
    country: '',
    attribution: '© OpenStreetMap contributors',
  })
})

test('createAddressLookup caches rounded coordinates, sends User-Agent, and enforces rate limit', async () => {
  const calls = []
  const timestamps = []
  const lookup = createAddressLookup({
    minIntervalMs: 35,
    fetchImpl: async (url, options) => {
      calls.push({ url, headers: options.headers })
      timestamps.push(Date.now())
      return new Response(
        JSON.stringify({
          display_name: 'Road 11, Banani, Dhaka',
          address: { neighbourhood: 'Banani', country: 'Bangladesh' },
        }),
      )
    },
  })

  // Same 4-decimal bucket shares one upstream call.
  const [a, b] = await Promise.all([
    lookup(23.81031, 90.41251),
    lookup(23.81034, 90.41254),
  ])
  assert.equal(calls.length, 1)
  assert.equal(a.address, 'Road 11, Banani, Dhaka')
  assert.deepEqual(a, b)
  assert.match(calls[0].headers['User-Agent'], /earth-pulse/)

  // Different coordinate waits at least minIntervalMs before hitting upstream.
  await lookup(23.8200, 90.4200)
  assert.equal(calls.length, 2)
  assert.ok(timestamps[1] - timestamps[0] >= 30)
})

test('createAddressLookup does not cache upstream errors', async () => {
  let attempt = 0
  const lookup = createAddressLookup({
    minIntervalMs: 1,
    fetchImpl: async () => {
      attempt += 1
      if (attempt === 1) return new Response('busy', { status: 503 })
      return new Response(JSON.stringify({ display_name: 'Recovered St', address: {} }))
    },
  })

  await assert.rejects(() => lookup(23.81, 90.41), /503/)
  const recovered = await lookup(23.81, 90.41)
  assert.equal(recovered.address, 'Recovered St')
  assert.equal(attempt, 2)
})

test('getAddress rejects missing or out-of-range coordinates with 400', async () => {
  for (const query of [{}, { lat: '91', lon: '90' }, { lat: '23', lon: '-181' }, { lat: 'abc', lon: '90' }]) {
    const res = mockRes()
    await getAddress({ query }, res)
    assert.equal(res.statusCode, 400)
    assert.ok(res.body.error)
  }
})
