import { FACILITY_TYPES, FACILITY_TYPE_ORDER } from '../services/facilityTypes'
import { formatNumber } from '../services/format'
import type { Statistics } from '../types/api'
import { Skeleton } from './ui/States'

export function StatTiles({ stats, loading }: { stats: Statistics | null; loading: boolean }) {
  if (loading || !stats) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    )
  }
  const counts = Object.fromEntries(stats.by_type.map((t) => [t.facility_type, t.count]))
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div className="col-span-2 rounded-2xl bg-slate-900 p-4 text-white lg:col-span-1">
        <p className="text-sm text-slate-300">Établissements</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{formatNumber(stats.total)}</p>
        
      </div>
      {FACILITY_TYPE_ORDER.map((type) => {
        const meta = FACILITY_TYPES[type]
        const Icon = meta.icon
        return (
          <div key={type} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <span className="grid size-5 place-items-center rounded-full" style={{ backgroundColor: meta.color }}>
                <Icon className="size-3 text-white" aria-hidden="true" />
              </span>
              {meta.plural}
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{formatNumber(counts[type] ?? 0)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.total ? `${formatNumber(((counts[type] ?? 0) / stats.total) * 100, 1)} % du total` : '-'}
            </p>
          </div>
        )
      })}
    </div>
  )
}
