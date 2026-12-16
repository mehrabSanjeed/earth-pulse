import { useEffect, useMemo, useRef } from 'react'
import { flyTo, useMap } from '../../shared/map/mapContext'
import { useGeoJsonSource, useMapClick, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import Hud from '../../shared/layers/Hud'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'
import {
  buildLocationGeoJson,
  formatAccuracy,
  formatCoord,
  formatSpeed,
} from './location'
import useAddress from './useAddress'
import useFollowLocation from './useFollowLocation'
import useLocation from './useLocation'
import LocationHud from './components/LocationHud'
import FollowBanner from './components/FollowBanner'
import './land.css'

// Layer specs live outside the component because useMapLayer reads them once.
const ACCURACY_FILL_LAYER = {
  id: 'land-accuracy-fill',
  type: 'fill',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: {
    'fill-color': '#6fc2c9',
    'fill-opacity': 0.16,
  },
}

const ACCURACY_RING_LAYER = {
  id: 'land-accuracy-ring',
  type: 'line',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: {
    'line-color': '#6fc2c9',
    'line-opacity': 0.55,
    'line-width': 1.5,
  },
}

const ME_HALO_LAYER = {
  id: 'land-me-halo',
  type: 'circle',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: {
    'circle-radius': 14,
    'circle-color': '#6fc2c9',
    'circle-opacity': 0.24,
  },
}

const ME_MARKER_LAYER = {
  id: 'land-me-marker',
  type: 'circle',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: {
    'circle-radius': 7,
    'circle-color': '#6fc2c9',
    'circle-stroke-color': '#ffffff',
    'circle-stroke-width': 2.5,
  },
}

function formatTime(date) {
  return date ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
}

function formatPair([lng, lat]) {
  const latPart = formatCoord(lat, 'lat')
  const lngPart = formatCoord(lng, 'lng')
  return `${latPart.number} ${latPart.hemisphere}, ${lngPart.number} ${lngPart.hemisphere}`
}

export default function LandLayer() {
  const map = useMap()
  const { selectedId, select, isFree } = useSelection()
  const { position, status, error, retry } = useLocation()
  const { following, stopFollowing, toggleFollow } = useFollowLocation(map, position?.lngLat)
  const addressInfo = useAddress(position?.lngLat)

  // Auto-select our marker once when a fix arrives and no other layer owns the selection.
  const isFreeRef = useRef(isFree)
  const autoSelectedRef = useRef(false)
  useEffect(() => {
    isFreeRef.current = isFree
  }, [isFree])
  useEffect(() => {
    if (position && !autoSelectedRef.current) {
      autoSelectedRef.current = true
      if (isFreeRef.current) select('me')
    }
  }, [position, select])

  useReportStatus({
    state: status,
    updatedAt: position?.updatedAt ?? null,
    message: error,
  })

  const geoJson = useMemo(() => buildLocationGeoJson(position), [position])

  // Always in order: source -> layers (bottom to top) -> click handler.
  useGeoJsonSource('land-me', geoJson)
  useMapLayer(ACCURACY_FILL_LAYER)
  useMapLayer(ACCURACY_RING_LAYER)
  useMapLayer(ME_HALO_LAYER)
  useMapLayer(ME_MARKER_LAYER)
  useMapClick('land-me-marker', () => select('me'))

  const handleFollowToggle = () => {
    if (!following) select('me')
    toggleFollow()
  }

  const handleCenter = () => {
    if (!position) return
    select('me')
    flyTo(map, position.lngLat, 13)
  }

  const tagLabel = following ? 'Following' : status === 'live' ? 'Live' : status === 'error' ? 'Unavailable' : 'Locating'
  const tagColor = status === 'error' ? 'var(--critical)' : status === 'live' ? 'var(--accent)' : 'var(--warning)'
  const subtitle = addressInfo.locality
    ? [addressInfo.locality, addressInfo.country].filter(Boolean).join(', ')
    : status === 'live'
      ? 'Live GPS position'
      : 'Waiting for browser location'

  const addressText = addressInfo.address
    || addressInfo.error
    || (position ? 'Looking up address…' : 'Address appears once your location is found.')

  return (
    <>
      {position && selectedId === 'me' && (
        <>
          <MapLabel lngLat={position.lngLat}>
            <span className="globe-label-key">You</span>
            <span className="globe-label-value">{formatAccuracy(position.accuracy)}</span>
          </MapLabel>
          <Hud>
            <LocationHud position={position} />
          </Hud>
        </>
      )}

      {following && position && (
        <FollowBanner
          label={addressInfo.locality || 'your location'}
          onStop={stopFollowing}
        />
      )}

      <article className="card land-card">
        <header className="details-header">
          <div>
            <h2 className="details-title">Your location</h2>
            <p className="details-subtitle">{subtitle}</p>
          </div>
          <span className="dot-tag" style={{ '--dot-color': tagColor }}>
            {tagLabel}
          </span>
        </header>

        {error && (
          <>
            <p className="card-note" role="status">{error}</p>
            <div className="land-actions">
              <button type="button" className="ghost-button" onClick={retry}>
                Retry location
              </button>
            </div>
          </>
        )}

        {position && (
          <>
            <div className="land-address-box">
              <div className="land-address-label">Current address</div>
              <p className={`land-address-text${addressInfo.address ? '' : ' is-muted'}`}>
                {addressText}
              </p>
              {addressInfo.address && (
                <p className="land-address-attrib">{addressInfo.attribution}</p>
              )}
            </div>

            <dl className="data-grid">
              <div><dt>Coordinates</dt><dd>{formatPair(position.lngLat)}</dd></div>
              <div><dt>Accuracy</dt><dd>{formatAccuracy(position.accuracy)}</dd></div>
              <div><dt>Speed</dt><dd>{formatSpeed(position.speed)}</dd></div>
              <div><dt>Updated</dt><dd>{formatTime(position.updatedAt)}</dd></div>
            </dl>

            <div className="land-actions">
              <button
                type="button"
                className={following ? 'ghost-button' : 'ghost-button land-follow-button'}
                onClick={handleFollowToggle}
              >
                {following ? 'Stop following' : 'Follow my location'}
              </button>
              {!following && (
                <button type="button" className="ghost-button" onClick={handleCenter}>
                  Center on me
                </button>
              )}
            </div>

            <p className="card-note">
              {following
                ? 'Map stays centered as you move. Drag the map to stop.'
                : 'Turn on Follow mode to keep the map centered as you move.'}
            </p>
          </>
        )}

        {!position && !error && (
          <p className="card-note">Finding your location…</p>
        )}
      </article>
    </>
  )
}
