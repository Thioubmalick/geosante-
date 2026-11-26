import { useAsync } from '../../hooks/useAsync'
import { api } from '../../services/api'
import type { Zone, ZoneKind } from '../../types/api'

interface Props {
  kind?: ZoneKind
  value: number | null
  onChange: (zone: Zone | null) => void
  label?: string
  placeholder?: string
  department?: string
  id?: string
}

/** Liste déroulante alimentée par les limites administratives OSM importées en base. */
export function ZoneSelect({ kind = 'department', value, onChange, label, placeholder, department, id }: Props) {
  const { data, loading, error } = useAsync((signal) => api.zones(kind, { department }, signal), [kind, department])
  const selectId = id ?? `zone-${kind}`
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={selectId} className="text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <select
        id={selectId}
        value={value ?? ''}
        disabled={loading || !!error}
        onChange={(e) => onChange(data?.find((z) => z.id === Number(e.target.value)) ?? null)}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none disabled:bg-slate-50"
      >
        <option value="">{loading ? 'Chargement...' : error ? 'Zones indisponibles' : (placeholder ?? 'Choisir...')}</option>
        {data?.map((zone) => (
          <option key={zone.id} value={zone.id}>
            {zone.name}
            {zone.facility_count ? ` (${zone.facility_count})` : ''}
          </option>
        ))}
      </select>
    </div>
  )
}
