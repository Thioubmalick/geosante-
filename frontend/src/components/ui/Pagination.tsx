import { ChevronLeft, ChevronRight } from 'lucide-react'

export function Pagination({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
}) {
  if (total <= limit) return null
  const page = Math.floor(offset / limit) + 1
  const pages = Math.ceil(total / limit)
  const btn =
    'inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white'
  return (
    <nav className="flex items-center justify-between gap-3 pt-4" aria-label="Pagination">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onChange(Math.max(0, offset - limit))}>
        <ChevronLeft className="size-4" aria-hidden="true" /> Précédent
      </button>
      <span className="text-sm text-slate-600">
        Page {page} sur {pages}
      </span>
      <button type="button" className={btn} disabled={page >= pages} onClick={() => onChange(offset + limit)}>
        Suivant <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
