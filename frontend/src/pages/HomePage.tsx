import { ArrowRight, Map, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FacilityListItem } from '../components/facility/FacilityListItem'
import { LocatePanel } from '../components/LocatePanel'
import { StatTiles } from '../components/StatTiles'
import { Card, CardHeader } from '../components/ui/Card'
import { TypeFilter } from '../components/ui/Filters'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useUserLocation } from '../hooks/UserLocationContext'
import { api } from '../services/api'
import { formatDate } from '../services/format'
import type { FacilityType } from '../types/api'

function NearestSection() {
  const { location } = useUserLocation()
  const [types, setTypes] = useState<FacilityType[]>(['pharmacy'])
  const nearest = useAsync(
    location ? (signal) => api.nearest(location, types, 5, signal) : null,
    [location?.lat, location?.lon, types.join(',')],
  )
  if (!location) return null
  return (
    <Card>
      <CardHeader
        title="Les 5 établissements les plus proches"
        description={location.source === 'gps' ? 'Depuis votre position' : `Depuis ${location.label}`}
        action={
          <Link to="/carte" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-900">
            Voir sur la carte <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />
      <div className="space-y-4 p-5">
        <TypeFilter value={types} onChange={setTypes} />
        {nearest.loading && <LoadingState label="Recherche des établissements proches..." />}
        {nearest.error && <ErrorState error={nearest.error} onRetry={nearest.reload} />}
        {nearest.data && nearest.data.length === 0 && <EmptyState title="Aucun établissement trouvé pour ces catégories." />}
        {nearest.data && nearest.data.length > 0 && !nearest.loading && (
          <div className="grid gap-3 md:grid-cols-2">
            {nearest.data.map((f) => (
              <FacilityListItem key={f.id} facility={f} />
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const stats = useAsync((signal) => api.statistics(signal), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `/etablissements?q=${encodeURIComponent(q)}` : '/etablissements')
  }

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 via-brand-700 to-teal-600 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-14">
        <div className="relative z-10 max-w-3xl">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">GéoSanté Sénégal</h1>
          <p className="mt-4 text-base text-brand-50 sm:text-lg">
            Pharmacies, hôpitaux, cliniques et centres médicaux près de chez vous.
          </p>
          <form onSubmit={submit} className="mt-6 flex flex-col gap-2 sm:flex-row" role="search">
            <label htmlFor="home-search" className="sr-only">
              Rechercher un établissement
            </label>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="home-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nom, ville ou commune (ex. « pharmacie Thiès »)"
                className="w-full rounded-xl border-0 bg-white py-3 pr-3 pl-10 text-slate-900 shadow-sm placeholder:text-slate-400 focus:ring-2 focus:ring-white/60 focus:outline-none"
                maxLength={100}
              />
            </div>
            <button type="submit" className="rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-slate-800">
              Rechercher
            </button>
          </form>
        </div>
        <Map className="absolute -right-10 -bottom-10 size-72 text-white/10" aria-hidden="true" />
      </section>

      <Card>
        <CardHeader title="Autour de moi" description="Utilisez votre position ou choisissez une ville." />
        <div className="p-5">
          <LocatePanel />
        </div>
      </Card>

      <NearestSection />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">En chiffres</h2>
          {stats.data?.last_sync && (
            <p className="text-xs text-slate-500">Mis à jour le {formatDate(stats.data.last_sync.finished_at)}</p>
          )}
        </div>
        {stats.error ? <ErrorState error={stats.error} onRetry={stats.reload} /> : <StatTiles stats={stats.data} loading={stats.loading} />}
        <div className="flex flex-wrap gap-3 pt-1">
          <Link to="/carte" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50">
            <Map className="size-4" aria-hidden="true" /> Explorer la carte
          </Link>
          <Link to="/statistiques" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50">
            Tableau de bord <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

    </div>
  )
}
