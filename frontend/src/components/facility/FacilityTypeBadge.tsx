import { FACILITY_TYPES } from '../../services/facilityTypes'
import type { FacilityType } from '../../types/api'

export function FacilityTypeBadge({ type }: { type: FacilityType }) {
  const meta = FACILITY_TYPES[type]
  const Icon = meta.icon
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      <span className="grid size-4 place-items-center rounded-full" style={{ backgroundColor: meta.color }}>
        <Icon className="size-2.5 text-white" aria-hidden="true" />
      </span>
      {meta.label}
    </span>
  )
}
