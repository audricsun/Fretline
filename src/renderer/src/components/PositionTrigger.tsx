import { ChevronDown, MapPin } from 'lucide-react'
import { positionLabel } from '../lib/positions'

interface PositionTriggerProps {
  activePosition: number
  onExplore: (position: number | null) => void
}

export function PositionTrigger({
  activePosition,
  onExplore
}: PositionTriggerProps): React.JSX.Element {
  return (
    <div className="position-strip">
      <button
        type="button"
        className="position-launch"
        onClick={() => onExplore(activePosition)}
        title="Browse common guitar and ukulele voicings"
      >
        <MapPin size={12} />
        <span className="position-launch__label">Position</span>
        <strong>{positionLabel(activePosition)}</strong>
        <ChevronDown size={12} />
      </button>
    </div>
  )
}
