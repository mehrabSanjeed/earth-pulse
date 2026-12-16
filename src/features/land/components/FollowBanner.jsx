import { createPortal } from 'react-dom'
import { useMap } from '../../../shared/map/mapContext'

/** Floating pill over the globe while follow mode keeps the map centered on the user. */
export default function FollowBanner({ label, onStop }) {
  const map = useMap()
  return createPortal(
    <div className="land-follow-banner glass" role="status">
      <span>Following <strong>{label}</strong></span>
      <button type="button" className="ghost-button" onClick={onStop}>Stop</button>
    </div>,
    map.getContainer(),
  )
}
