import { useCallback, useEffect, useState } from 'react'
import { flyTo, prefersReducedMotion } from '../../shared/map/mapContext'

const FOLLOW_ZOOM = 13

/**
 * Follow mode for the user's own live location.
 * Flies to the user when enabled, keeps the map centered as they move,
 * and automatically turns off if the user drags the map.
 */
export default function useFollowLocation(map, lngLat) {
  const [following, setFollowing] = useState(false)
  const lng = lngLat?.[0] ?? null
  const lat = lngLat?.[1] ?? null

  const startFollowing = useCallback(() => {
    setFollowing(true)
    if (lng != null && lat != null) {
      flyTo(map, [lng, lat], FOLLOW_ZOOM)
      if (window.matchMedia('(max-width: 900px)').matches) {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      }
    }
  }, [map, lng, lat])

  const stopFollowing = useCallback(() => setFollowing(false), [])

  const toggleFollow = useCallback(() => {
    if (following) stopFollowing()
    else startFollowing()
  }, [following, startFollowing, stopFollowing])

  // Keep centered on every position update while follow mode is active.
  useEffect(() => {
    if (!following || lng == null || lat == null || map.isMoving()) return
    map.easeTo({
      center: [lng, lat],
      duration: prefersReducedMotion() ? 0 : 800,
    })
  }, [map, following, lng, lat])

  // Dragging the map hands control back to the user.
  useEffect(() => {
    if (!following) return undefined
    const onDragStart = () => setFollowing(false)
    map.on('dragstart', onDragStart)
    return () => map.off('dragstart', onDragStart)
  }, [map, following])

  return { following, startFollowing, stopFollowing, toggleFollow }
}
