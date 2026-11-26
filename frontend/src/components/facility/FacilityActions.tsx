import { FileText, MapPinned, Navigation } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useUserLocation } from '../../hooks/UserLocationContext'
import { directionsUrl } from '../../services/format'
import type { FacilitySummary } from '../../types/api'

const base =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ring-1 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500'

export function FacilityActions({
  facility,
  onShowOnMap,
  showDetailLink = true,
}: {
  facility: Pick<FacilitySummary, 'id' | 'latitude' | 'longitude'>
  onShowOnMap?: () => void
  showDetailLink?: boolean
}) {
  const { location } = useUserLocation()
  const destination = { lat: facility.latitude, lon: facility.longitude }
  const origin = location?.source === 'gps' ? location : null
  return (
    <div className="flex flex-wrap gap-2">
      {onShowOnMap ? (
        <button type="button" onClick={onShowOnMap} className={`${base} bg-white text-slate-700 ring-slate-200 hover:bg-slate-50`}>
          <MapPinned className="size-3.5" aria-hidden="true" /> Voir sur la carte
        </button>
      ) : (
        <Link to={`/carte?focus=${facility.id}`} className={`${base} bg-white text-slate-700 ring-slate-200 hover:bg-slate-50`}>
          <MapPinned className="size-3.5" aria-hidden="true" /> Voir sur la carte
        </Link>
      )}
      <a
        href={directionsUrl(destination, origin)}
        target="_blank"
        rel="noopener noreferrer"
        className={`${base} bg-brand-700 text-white ring-brand-700 hover:bg-brand-800`}
      >
        <Navigation className="size-3.5" aria-hidden="true" /> Itinéraire
      </a>
      {showDetailLink && (
        <Link to={`/etablissements/${facility.id}`} className={`${base} bg-white text-slate-700 ring-slate-200 hover:bg-slate-50`}>
          <FileText className="size-3.5" aria-hidden="true" /> Fiche
        </Link>
      )}
    </div>
  )
}
