import { FACILITY_TYPES, FACILITY_TYPE_ORDER } from '../../services/facilityTypes'

export function MapLegend() {
  return (
    <div className="pointer-events-auto rounded-xl bg-white/95 px-3 py-2 text-xs shadow-md ring-1 ring-slate-200">
      <p className="mb-1 font-semibold text-slate-700">Légende</p>
      <ul className="space-y-1">
        {FACILITY_TYPE_ORDER.map((type) => {
          const meta = FACILITY_TYPES[type]
          return (
            <li key={type} className="flex items-center gap-2 text-slate-700">
              <span
                className="grid size-4 place-items-center rounded-full text-[10px] font-bold text-white ring-1 ring-white"
                style={{ backgroundColor: meta.color }}
                aria-hidden="true"
              >
                {meta.glyph}
              </span>
              {meta.label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function SequentialLegend({
  title,
  colors,
  labels,
}: {
  title: string
  colors: string[]
  labels: string[]
}) {
  return (
    <div className="pointer-events-auto rounded-xl bg-white/95 px-3 py-2 text-xs shadow-md ring-1 ring-slate-200">
      <p className="mb-1 font-semibold text-slate-700">{title}</p>
      <ul className="space-y-1">
        {colors.map((color, i) => (
          <li key={color} className="flex items-center gap-2 text-slate-700">
            <span className="h-3 w-5 rounded-sm ring-1 ring-white" style={{ backgroundColor: color }} aria-hidden="true" />
            {labels[i]}
          </li>
        ))}
      </ul>
    </div>
  )
}
