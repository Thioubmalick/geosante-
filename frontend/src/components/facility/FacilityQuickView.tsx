import { Clock, ExternalLink, Globe, MapPin, Phone, X } from 'lucide-react'
import { useAsync } from '../../hooks/useAsync'
import { api } from '../../services/api'
import { displayName, formatDistance, locationLine } from '../../services/format'
import { FacilityActions } from './FacilityActions'
import { FacilityTypeBadge } from './FacilityTypeBadge'
import { ErrorState, LoadingState } from '../ui/States'

/** Fenêtre d'information affichée au clic sur un marqueur. */
export function FacilityQuickView({
  id,
  distanceKm,
  onClose,
}: {
  id: number
  distanceKm?: number | null
  onClose: () => void
}) {
  const { data, loading, error, reload } = useAsync((signal) => api.facility(id, signal), [id])
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Établissement sélectionné</p>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Fermer la fiche">
          <X className="size-4" />
        </button>
      </div>
      {loading && <LoadingState label="Chargement de la fiche..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && !loading && (
        <div className="mt-1 space-y-2">
          <h2 className="text-lg font-semibold text-slate-900">{displayName(data)}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <FacilityTypeBadge type={data.facility_type} />
            {distanceKm != null && <span className="text-sm font-semibold text-brand-800">{formatDistance(distanceKm)}</span>}
          </div>
          <p className="flex items-start gap-1.5 text-sm text-slate-600">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            {locationLine(data)}
          </p>
          {data.phone && (
            <p className="flex items-center gap-1.5 text-sm text-slate-600">
              <Phone className="size-3.5 text-slate-400" aria-hidden="true" />
              <a className="hover:underline" href={`tel:${data.phone.split('/')[0].replace(/\s+/g, '')}`}>{data.phone}</a>
            </p>
          )}
          {data.opening_hours && (
            <p className="flex items-center gap-1.5 text-sm text-slate-600">
              <Clock className="size-3.5 text-slate-400" aria-hidden="true" />
              <span className="font-mono text-xs">{data.opening_hours}</span>
            </p>
          )}
          {data.website && (
            <p className="flex items-center gap-1.5 text-sm">
              <Globe className="size-3.5 text-slate-400" aria-hidden="true" />
              <a className="truncate text-brand-700 hover:underline" href={data.website} target="_blank" rel="noopener noreferrer nofollow">
                {data.website.replace(/^https?:\/\//, '')}
              </a>
            </p>
          )}
          <FacilityActions facility={data} />
          <a href={data.osm_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
            Voir sur OpenStreetMap <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  )
}
