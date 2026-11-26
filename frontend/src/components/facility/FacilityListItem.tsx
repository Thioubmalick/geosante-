import { MapPin, Phone } from 'lucide-react'
import { displayName, formatDistance, locationLine, UNNAMED_LABEL } from '../../services/format'
import type { FacilitySummary } from '../../types/api'
import { FacilityActions } from './FacilityActions'
import { FacilityTypeBadge } from './FacilityTypeBadge'

export function FacilityListItem({
  facility,
  onShowOnMap,
  selected = false,
}: {
  facility: FacilitySummary
  onShowOnMap?: () => void
  selected?: boolean
}) {
  const name = displayName(facility)
  return (
    <article
      className={`rounded-xl border bg-white p-4 transition ${selected ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`truncate font-semibold ${name === UNNAMED_LABEL ? 'italic text-slate-500' : 'text-slate-900'}`}>{name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <FacilityTypeBadge type={facility.facility_type} />
          </div>
        </div>
        {facility.distance_km !== null && (
          <span className="shrink-0 rounded-lg bg-brand-50 px-2 py-1 text-sm font-semibold text-brand-800 tabular-nums">
            {formatDistance(facility.distance_km)}
          </span>
        )}
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
        <MapPin className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span>{locationLine(facility)}</span>
      </p>
      {facility.phone && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
          <Phone className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <a href={`tel:${facility.phone.split('/')[0].replace(/\s+/g, '')}`} className="hover:text-brand-700 hover:underline">
            {facility.phone}
          </a>
        </p>
      )}
      <div className="mt-3">
        <FacilityActions facility={facility} onShowOnMap={onShowOnMap} />
      </div>
    </article>
  )
}
