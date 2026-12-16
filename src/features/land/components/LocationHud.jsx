import { formatAccuracy, formatCoord, formatHeading, formatSpeed } from '../location'

function Coord({ label, value, axis }) {
  const { number, hemisphere } = formatCoord(value, axis)
  return (
    <div className="hud-coord">
      <span className="hud-coord-label">{label}</span>
      <span className="hud-coord-value">
        {number} <span className="hud-coord-hemi">{hemisphere}</span>
      </span>
    </div>
  )
}

export default function LocationHud({ position }) {
  const [lng, lat] = position.lngLat
  return (
    <section className="hud-readout" aria-label="Your live location">
      <Coord label="Lat" value={lat} axis="lat" />
      <Coord label="Lon" value={lng} axis="lng" />
      <div className="hud-chips">
        <div className="hud-chip"><strong>{formatAccuracy(position.accuracy)}</strong><span>accuracy</span></div>
        <div className="hud-chip"><strong>{formatSpeed(position.speed)}</strong><span>speed</span></div>
        <div className="hud-chip"><strong>{formatHeading(position.heading)}</strong><span>heading</span></div>
      </div>
    </section>
  )
}
