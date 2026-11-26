import { formatNumber } from '../../services/format'

interface Entry {
  name?: string | number
  value?: number | string | (number | string)[]
  color?: string
  dataKey?: string | number
}

/** Info-bulle sobre : texte en encre neutre, la pastille porte la couleur de la série. */
export function ChartTooltip({
  active,
  payload,
  label,
  unit = '',
}: {
  active?: boolean
  payload?: Entry[]
  label?: string | number
  unit?: string
}) {
  if (!active || !payload?.length) return null
  const total = payload.length > 1 ? payload.reduce((sum, p) => sum + (Number(p.value) || 0), 0) : null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-900">{label}</p>
      <ul className="space-y-0.5">
        {payload.map((p) => (
          <li key={String(p.dataKey)} className="flex items-center gap-2 text-slate-700">
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.color }} aria-hidden="true" />
            <span className="flex-1">{p.name}</span>
            <span className="font-medium text-slate-900 tabular-nums">
              {formatNumber(Number(p.value), 1)}
              {unit}
            </span>
          </li>
        ))}
      </ul>
      {total !== null && (
        <p className="mt-1 border-t border-slate-100 pt-1 text-right text-slate-600">
          Total : <span className="font-semibold text-slate-900">{formatNumber(total)}</span>
        </p>
      )}
    </div>
  )
}
