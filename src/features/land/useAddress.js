import { useEffect, useRef, useState } from 'react'
import { shouldRefreshAddress } from './location'

/**
 * Resolves the current street/place address from `/api/land/address`
 * only when the user moves at least 50 metres from the last queried spot.
 */
export default function useAddress(lngLat) {
  const lng = lngLat?.[0] ?? null
  const lat = lngLat?.[1] ?? null
  const lastQueriedRef = useRef(null)

  const [result, setResult] = useState({
    address: '',
    locality: '',
    country: '',
    attribution: '© OpenStreetMap contributors',
    error: '',
  })

  useEffect(() => {
    if (lng == null || lat == null) return undefined
    const next = [lng, lat]
    if (!shouldRefreshAddress(lastQueriedRef.current, next)) return undefined

    const controller = new AbortController()
    const params = new URLSearchParams({ lat: String(lat), lon: String(lng) })

    fetch(`/api/land/address?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Address lookup failed')
        return data
      })
      .then((data) => {
        lastQueriedRef.current = next
        setResult({
          address: data.address ?? '',
          locality: data.locality ?? '',
          country: data.country ?? '',
          attribution: data.attribution || '© OpenStreetMap contributors',
          error: '',
        })
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setResult((current) => ({
          ...current,
          error: 'Could not look up the current address',
        }))
      })

    return () => controller.abort()
  }, [lng, lat])

  return result
}
