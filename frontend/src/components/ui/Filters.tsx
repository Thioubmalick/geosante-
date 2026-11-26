import { FACILITY_TYPES, FACILITY_TYPE_ORDER } from '../../services/facilityTypes'
import type { FacilityType } from '../../types/api'

export function TypeFilter({
  value,
  onChange,
  size = 'md',
}: {
  value: FacilityType[]
  onChange: (types: FacilityType[]) => void
  size?: 'sm' | 'md'
}) {
  const toggle = (type: FacilityType) =>
    onChange(value.includes(type) ? value.filter((t) => t !== type) : [...value, type])
  const allSelected = value.length === 0
  const pad = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par catégorie">
      <button
        type="button"
        onClick={() => onChange([])}
        aria-pressed={allSelected}
        className={`rounded-full font-medium ring-1 transition ${pad} ${
          allSelected ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
        }`}
      >
        Tous
      </button>
      {FACILITY_TYPE_ORDER.map((type) => {
        const meta = FACILITY_TYPES[type]
        const active = value.includes(type)
        const Icon = meta.icon
        return (
          <button
            key={type}
            type="button"
            onClick={() => toggle(type)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-full font-medium ring-1 transition ${pad} ${
              active ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="grid size-4 place-items-center rounded-full" style={{ backgroundColor: meta.color }}>
              <Icon className="size-2.5 text-white" aria-hidden="true" />
            </span>
            {meta.plural}
          </button>
        )
      })}
    </div>
  )
}

export const RADIUS_OPTIONS = [1, 3, 5, 10] as const

export function RadiusSelector({ value, onChange }: { value: number; onChange: (km: number) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Rayon de recherche">
      {RADIUS_OPTIONS.map((km) => (
        <button
          key={km}
          type="button"
          role="radio"
          aria-checked={value === km}
          onClick={() => onChange(km)}
          className={`rounded-md px-3 py-1 text-sm font-medium transition ${
            value === km ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {km} km
        </button>
      ))}
    </div>
  )
}
