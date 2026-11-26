import { ArrowDownWideNarrow, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FacilityListItem } from '../components/facility/FacilityListItem'
import { PageHeader } from '../components/ui/Card'
import { TypeFilter } from '../components/ui/Filters'
import { Pagination } from '../components/ui/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { ZoneSelect } from '../components/ui/ZoneSelect'
import { useAsync } from '../hooks/useAsync'
import { useDebounce } from '../hooks/useDebounce'
import { useUserLocation } from '../hooks/UserLocationContext'
import { api } from '../services/api'
import { formatNumber } from '../services/format'
import type { FacilityType, Zone } from '../types/api'

const PAGE_SIZE = 20
const VALID_TYPES: FacilityType[] = ['pharmacy', 'hospital', 'clinic', 'medical_centre']

export default function FacilitiesPage() {
  const [params, setParams] = useSearchParams()
  const { location } = useUserLocation()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [types, setTypes] = useState<FacilityType[]>(
    params.getAll('type').filter((t): t is FacilityType => VALID_TYPES.includes(t as FacilityType)),
  )
  const [city, setCity] = useState<Pick<Zone, 'id' | 'name'> | null>(null)
  const [commune, setCommune] = useState<Pick<Zone, 'id' | 'name'> | null>(null)
  const [offset, setOffset] = useState(0)
  const debounced = useDebounce(query.trim(), 350)

  useEffect(() => {
    const next = new URLSearchParams()
    if (debounced) next.set('q', debounced)
    types.forEach((t) => next.append('type', t))
    setParams(next, { replace: true })
  }, [debounced, types, setParams])

  useEffect(() => setOffset(0), [debounced, types, city, commune, location])

  const searching = debounced.length >= 2
  const result = useAsync(
    (signal) => {
      const base = { types, city: city?.name, point: location, limit: PAGE_SIZE, offset }
      return searching
        ? api.searchFacilities(debounced, base, signal)
        : api.listFacilities({ ...base, commune: commune?.name }, signal)
    },
    [debounced, types.join(','), city?.name, commune?.name, location?.lat, location?.lon, offset],
  )

  return (
    <div>
      <PageHeader
        title="Établissements de santé"
        
      />

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 lg:sticky lg:top-20 lg:self-start">
          <div>
            <label htmlFor="facility-search" className="text-xs font-medium text-slate-600">
              Recherche
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="facility-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nom, ville, commune..."
                maxLength={100}
                className="w-full rounded-lg border border-slate-200 py-2 pr-8 pl-9 text-sm shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label="Effacer la recherche">
                  <X className="size-4" />
                </button>
              )}
            </div>
            {query.trim().length === 1 && <p className="mt-1 text-xs text-slate-500">Saisissez au moins 2 caractères.</p>}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">Catégorie</p>
            <TypeFilter value={types} onChange={setTypes} size="sm" />
          </div>

          <ZoneSelect
            id="filter-city"
            label="Ville (département)"
            placeholder="Toutes les villes"
            value={city?.id ?? null}
            onChange={(zone) => {
              setCity(zone)
              setCommune(null)
            }}
          />
          {city && !searching && (
            <ZoneSelect
              id="filter-commune"
              kind="commune"
              department={city.name}
              label="Commune"
              placeholder="Toutes les communes"
              value={commune?.id ?? null}
              onChange={setCommune}
            />
          )}

          <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <ArrowDownWideNarrow className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {location
              ? `Tri par distance depuis : ${location.label}.`
              : 'Localisez-vous pour trier par distance.'}
          </p>
        </aside>

        <section aria-live="polite">
          {result.loading && <LoadingState label="Chargement des établissements..." />}
          {result.error && <ErrorState error={result.error} onRetry={result.reload} />}
          {result.data && !result.loading && (
            <>
              <p className="mb-3 text-sm text-slate-600">
                <strong className="text-slate-900">{formatNumber(result.data.total)}</strong> résultat{result.data.total > 1 ? 's' : ''}
                {searching && <> pour « {debounced} »</>}
              </p>
              {result.data.items.length === 0 ? (
                <EmptyState title="Aucun établissement ne correspond à ces critères.">
                  <p>Essayez un autre nom, retirez un filtre ou vérifiez l'orthographe.</p>
                </EmptyState>
              ) : (
                <div className="grid gap-3 xl:grid-cols-2">
                  {result.data.items.map((f) => (
                    <FacilityListItem key={f.id} facility={f} />
                  ))}
                </div>
              )}
              <Pagination
                total={result.data.total}
                limit={PAGE_SIZE}
                offset={offset}
                onChange={(next) => {
                  setOffset(next)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            </>
          )}
        </section>
      </div>
    </div>
  )
}
