import { useCallback, useEffect, useState } from 'react'
import { clampAccuracy, geolocationErrorMessage } from './location'

const hasGeolocation = () => typeof navigator !== 'undefined' && 'geolocation' in navigator

/**
 * Watches the browser's live GPS/Wi-Fi position while the Land layer is mounted.
 * Cleans up the watch automatically when the layer is turned off.
 */
export default function useLocation() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(() => ({
    position: null,
    status: hasGeolocation() ? 'loading' : 'error',
    error: hasGeolocation() ? '' : 'This browser cannot determine your location',
  }))

  useEffect(() => {
    if (!hasGeolocation()) return undefined
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setState({
          position: {
            lngLat: [coords.longitude, coords.latitude],
            accuracy: clampAccuracy(coords.accuracy),
            speed: coords.speed,
            heading: coords.heading,
            updatedAt: new Date(),
          },
          status: 'live',
          error: '',
        })
      },
      (err) => {
        setState((current) => ({
          ...current,
          status: 'error',
          error: geolocationErrorMessage(err),
        }))
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [attempt])

  const retry = useCallback(() => {
    if (!hasGeolocation()) return
    setState((current) => ({ ...current, status: 'loading', error: '' }))
    setAttempt((n) => n + 1)
  }, [])

  return { ...state, retry }
}
