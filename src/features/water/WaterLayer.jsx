import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useViewport } from '../../shared/map/mapContext'
import { EMPTY_COLLECTION, sdfIcon, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'
import './water.css'

const REFRESH_MS = 15000
const SHIP_PATH = 'M12 2 20 10h-3l1 7 3 3H3l3-3 1-7H4l8-8Zm-2 10-1 5h6l-1-5h-4Z'

const VESSEL_LAYER = {
  id: 'water-vessels-icons',
  type: 'symbol',
  source: 'water-vessels',
  layout: {
    'icon-image': 'water-ship',
    'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.42, 6, 0.72, 10, 0.95],
    'icon-rotate': ['coalesce', ['get', 'cog'], ['get', 'heading'], 0],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
    'symbol-sort-key': ['case', ['get', 'selected'], 1, 0],
  },
  paint: {
    'icon-color': ['case', ['get', 'selected'], '#ffffff', ['get', 'color']],
    'icon-halo-color': 'rgba(0, 0, 0, 0.65)',
    'icon-halo-width': 1.2,
  },
}

const SELECTED_LAYER = {
  id: 'water-vessels-selected',
  type: 'circle',
  source: 'water-vessels',
  filter: ['==', ['get', 'selected'], true],
  paint: {
    'circle-radius': 16,
    'circle-color': 'rgba(111, 194, 201, 0.12)',
    'circle-stroke-color': '#6fc2c9',
    'circle-stroke-width': 1,
    'circle-stroke-opacity': 0.75,
  },
}

function vesselKind(type) {
  const code = Number(type)
  if (code === 30) return { label: 'Fishing', color: '#f59e0b' }
  if (code >= 60 && code <= 69) return { label: 'Passenger', color: '#a78bfa' }
  if (code >= 70 && code <= 79) return { label: 'Cargo', color: '#38bdf8' }
  if (code >= 80 && code <= 89) return { label: 'Tanker', color: '#fb7185' }
  if (code === 36) return { label: 'Sailing', color: '#34d399' }
  if (code === 37) return { label: 'Pleasure craft', color: '#34d399' }
  if (code >= 20 && code <= 89) return { label: 'Other vessel', color: '#f97316' }
  return { label: 'Unknown type', color: '#94a3b8' }
}

function vesselCollection(features, selectedId) {
  return {
    type: 'FeatureCollection',
    features: features.map((feature) => {
      const properties = feature.properties ?? {}
      const kind = vesselKind(properties.type)
      return {
        ...feature,
        properties: {
          ...properties,
          color: kind.color,
          selected: String(properties.mmsi) === selectedId,
        },
      }
    }),
  }
}

function viewBox(bounds) {
  let south = Math.max(-85, bounds.getSouth())
  let north = Math.min(85, bounds.getNorth())
  let west = Math.max(-180, bounds.getWest())
  let east = Math.min(180, bounds.getEast())
  const centerLat = (south + north) / 2
  const centerLon = (west + east) / 2
  let height = Math.max(0.1, north - south)
  let width = Math.max(0.1, east - west)
  const area = width * height
  if (area > 100) {
    const scale = Math.sqrt(100 / area)
    width *= scale
    height *= scale
    south = centerLat - height / 2
    north = centerLat + height / 2
    west = centerLon - width / 2
    east = centerLon + width / 2
  }
  return [south, west, north, east].map((number) => number.toFixed(3)).join(',')
}

function numberOrDash(value, suffix = '') {
  return value == null || !Number.isFinite(Number(value)) ? '—' : `${Number(value).toFixed(1)}${suffix}`
}

export default function WaterLayer() {
  const viewport = useViewport()
  const { selectedId, select, isFree } = useSelection()
  const [feed, setFeed] = useState({ features: [], state: 'loading', updatedAt: null, message: '' })
  const [detailsState, setDetailsState] = useState({ mmsi: null, data: null, error: '' })
  const lastFeatures = useRef([])
  const mmsi = selectedId == null ? null : String(selectedId)
  const selectedIdRef = useRef(selectedId)
  const isFreeRef = useRef(isFree)
  useEffect(() => { selectedIdRef.current = selectedId; isFreeRef.current = isFree }, [selectedId, isFree])
  const featureCollection = useMemo(() => vesselCollection(feed.features, mmsi), [feed.features, mmsi])
  const selected = useMemo(
    () => feed.features.find((feature) => String(feature.properties?.mmsi) === mmsi) ?? null,
    [feed.features, mmsi],
  )
  const properties = selected?.properties ?? {}
  const kind = vesselKind(properties.type)
  const details = detailsState.mmsi === mmsi ? detailsState.data : null
  const detailsError = detailsState.mmsi === mmsi ? detailsState.error : ''

  useMapImage('water-ship', () => sdfIcon(SHIP_PATH))
  useGeoJsonSource('water-vessels', featureCollection ?? EMPTY_COLLECTION)
  useMapLayer(SELECTED_LAYER)
  useMapLayer(VESSEL_LAYER)
  useMapClick('water-vessels-icons', (feature) => select(String(feature.properties.mmsi)))

  const refresh = useCallback(async (bbox, signal) => {
    const response = await fetch(`/api/water/vessels?bbox=${encodeURIComponent(bbox)}`, { signal })
    if (!response.ok) throw new Error(`AIS provider returned ${response.status}`)
    const payload = await response.json()
    return payload.features ?? []
  }, [])

  useEffect(() => {
    if (!viewport?.bounds) return undefined
    const bbox = viewBox(viewport.bounds)
    let active = true
    let controller
    let timer

    const load = () => {
      if (document.hidden) {
        timer = window.setTimeout(load, REFRESH_MS)
        return
      }
      controller = new AbortController()
      refresh(bbox, controller.signal)
        .then((features) => {
          if (!active) return
          lastFeatures.current = features
          setFeed({ features, state: 'live', updatedAt: new Date(), message: '' })
          if (isFreeRef.current && selectedIdRef.current == null && features.length) select(String(features[0].properties.mmsi))
        })
        .catch((error) => {
          if (!active || error.name === 'AbortError') return
          setFeed((current) => ({
            ...current,
            features: lastFeatures.current.length ? lastFeatures.current : current.features,
            state: 'error',
            message: 'AIS positions are unavailable. Check the API server connection.',
          }))
        })
        .finally(() => {
          if (active) timer = window.setTimeout(load, REFRESH_MS)
        })
    }

    load()
    const onVisibility = () => {
      if (!document.hidden) {
        clearTimeout(timer)
        controller?.abort()
        load()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [viewport, refresh, select])

  useEffect(() => {
    if (!mmsi) return undefined
    const controller = new AbortController()
    fetch(`/api/water/vessels/${encodeURIComponent(mmsi)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Vessel details returned ${response.status}`)
        return response.json()
      })
      .then((payload) => setDetailsState({ mmsi, data: payload.properties ?? payload, error: '' }))
      .catch((error) => {
        if (error.name !== 'AbortError') setDetailsState({ mmsi, data: null, error: 'Reported voyage details are temporarily unavailable.' })
      })
    return () => controller.abort()
  }, [mmsi])

  useReportStatus({ state: feed.state, updatedAt: feed.updatedAt, message: feed.message })

  const destination = details?.destination
    ?? details?.destination_reported
    ?? details?.particulars?.destination
    ?? 'Not reported'

  return (
    <>
      <article className="card water-card">
        <header className="details-header">
          <div>
            <h2 className="card-title">{properties.name || (selected ? 'Unknown vessel' : 'Vessels')}</h2>
            <p className="details-subtitle">{selected ? kind.label : 'Live AIS positions for the visible map area'}</p>
          </div>
          {selected && <span className="dot-tag" style={{ '--dot-color': kind.color }}>{kind.label}</span>}
        </header>

        {selected ? (
          <>
            <dl className="data-grid">
              <div><dt>MMSI</dt><dd>{properties.mmsi}</dd></div>
              <div><dt>Vessel type</dt><dd>{kind.label}</dd></div>
              <div><dt>Speed</dt><dd>{numberOrDash(properties.sog, ' kn')}</dd></div>
              <div><dt>Course</dt><dd>{numberOrDash(properties.cog, '°')}</dd></div>
              <div className="water-destination"><dt>Reported destination</dt><dd>{destination}</dd></div>
            </dl>
            <p className="card-note">
              {detailsError || `Position reports refresh every 15 seconds. ${properties.seen ? `Last reported ${new Date(properties.seen).toLocaleTimeString()}.` : ''}`}
            </p>
          </>
        ) : (
          <p className="card-note">
            {feed.state === 'loading'
              ? 'Loading vessel positions…'
              : feed.state === 'error'
                ? 'The AIS service is not reachable from the API server.'
                : 'No vessels reported in this area. Pan or zoom to a busier shipping area.'}
          </p>
        )}
        {feed.features.length > 0 && <p className="card-note">{feed.features.length} vessels in view · Open Waters AIS</p>}
        <div className="water-type-legend" aria-label="Vessel type colors">
          <span><i className="cargo" />Cargo</span>
          <span><i className="tanker" />Tanker</span>
          <span><i className="passenger" />Passenger</span>
          <span><i className="fishing" />Fishing</span>
        </div>
        <p className="card-note water-attribution">
          AIS data from <a href="https://openwaters.io/ais/" target="_blank" rel="noreferrer">Open Waters</a>
        </p>
      </article>

      {selected && <MapLabel lngLat={selected.geometry.coordinates}>
        <span className="globe-label-key">{properties.name || 'Unknown vessel'}</span>
        <span className="globe-label-value">MMSI {properties.mmsi}</span>
      </MapLabel>}
    </>
  )
}
