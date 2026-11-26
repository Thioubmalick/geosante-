import { Flame, Layers, MapPin } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BaseMap } from '../components/map/BaseMap'
import { FacilityMarkersLayer } from '../components/map/FacilityMarkersLayer'
import { HeatLayer } from '../components/map/HeatLayer'
import { FlyTo, UserLocationLayer } from '../components/map/MapControllers'
import { MapLegend } from '../components/map/MapLegend'
import { FacilityListItem } from '../components/facility/FacilityListItem'
import { FacilityQuickView } from '../components/facility/FacilityQuickView'
import { LocatePanel } from '../components/LocatePanel'
import { RadiusSelector, TypeFilter } from '../components/ui/Filters'
import { EmptyState, ErrorState, LoadingState, Spinner } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useUserLocation } from '../hooks/UserLocationContext'
import { api } from '../services/api'
import { formatNumber } from '../services/format'
import type { FacilityType, GeoPoint } from '../types/api'

type Layer = 'markers' | 'heat'

export default function MapPage() {
  const [params, setParams] = useSearchParams()
  const { location } = useUserLocation()
  const [types, setTypes] = useState<FacilityType[]>([])
  const [radiusKm, setRadiusKm] = useState(3)
  const [layer, setLayer] = useState<Layer>('markers')
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const focus = Number(params.get('focus'))
    return Number.isInteger(focus) && focus > 0 ? focus : null
  })
  const [flyTarget, setFlyTarget] = useState<(GeoPoint & { key: number }) | null>(null)

  const typeKey = types.join(',')
  const markers = useAsync((signal) => api.markers({ types }, signal), [typeKey])
  const heat = useAsync(layer === 'heat' ? (signal) => api.density(types, undefined, signal) : null, [layer, typeKey])
  const nearby = useAsync(
    location ? (signal) => api.nearby(location, radiusKm, types, 100, signal) : null,
    [location?.lat, location?.lon, radiusKm, typeKey],
  )

  // ?focus=id
  const focusId = Number(params.get('focus')) || null
  const focus = useAsync(focusId ? (signal) => api.facility(focusId, signal) : null, [focusId])
  useEffect(() => {
    if (focus.data) setSelectedId(focus.data.id)
  }, [focus.data])

  useEffect(() => {
    if (location) setFlyTarget({ lat: location.lat, lon: location.lon, key: Date.now() })
  }, [location])

  const select = (id: number | null) => {
    setSelectedId(id)
    if (id === null && params.has('focus')) {
      params.delete('focus')
      setParams(params, { replace: true })
    }
  }

  const showOnMap = (id: number) => {
    setSelectedId(id)
    if (window.matchMedia('(max-width: 1023px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const selectedDistance = useMemo(
    () => nearby.data?.items.find((f) => f.id === selectedId)?.distance_km ?? null,
    [nearby.data, selectedId],
  )

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {/* Carte */}
      <div className="relative h-[55vh] lg:order-2 lg:h-auto lg:flex-1">
        <BaseMap className="absolute inset-0">
          {layer === 'markers' && markers.data && (
            <FacilityMarkersLayer
              markers={markers.data}
              selectedId={selectedId}
              onSelect={(id) => select(id)}
              origin={location?.source === 'gps' ? location : null}
            />
          )}
          {layer === 'heat' && heat.data && <HeatLayer points={heat.data.points} />}
          {location && <UserLocationLayer location={location} radiusKm={radiusKm} />}
          {flyTarget && <FlyTo key={flyTarget.key} lat={flyTarget.lat} lon={flyTarget.lon} zoom={14} />}
        </BaseMap>

        <div className="pointer-events-none absolute top-3 right-3 z-[1000] flex flex-col items-end gap-2">
          <div className="pointer-events-auto inline-flex rounded-xl bg-white p-1 shadow-md ring-1 ring-slate-200" role="radiogroup" aria-label="Couche affichée">
            {([
              ['markers', 'Établissements', Layers],
              ['heat', 'Densité', Flame],
            ] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={layer === value}
                onClick={() => setLayer(value)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  layer === value ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          {layer === 'markers' && <MapLegend />}
          {layer === 'heat' && (
            <p className="pointer-events-auto max-w-56 rounded-xl bg-white/95 px-3 py-2 text-xs text-slate-600 shadow-md ring-1 ring-slate-200">
              Bleu foncé : forte concentration
            </p>
          )}
        </div>

        {(markers.loading || heat.loading) && (
          <div className="absolute bottom-8 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm shadow-md">
            <Spinner className="size-4" /> Chargement de la carte...
          </div>
        )}
        {markers.error && (
          <div className="absolute inset-x-3 bottom-8 z-[1000] mx-auto max-w-md">
            <ErrorState error={markers.error} onRetry={markers.reload} />
          </div>
        )}
      </div>

      {/* Panneau latéral */}
      <aside className="w-full space-y-4 border-slate-200 bg-slate-50 p-4 lg:order-1 lg:h-[calc(100vh-4rem)] lg:w-[400px] lg:overflow-y-auto lg:border-r">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Carte des établissements</h1>
          <p className="text-sm text-slate-500">
            {markers.data ? `${formatNumber(markers.data.length)} établissements affichés` : 'Chargement...'}
          </p>
        </div>

        <LocatePanel compact />

        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Catégories</p>
          <TypeFilter value={types} onChange={setTypes} size="sm" />
        </div>

        {selectedId !== null && (
          <FacilityQuickView id={selectedId} distanceKm={selectedDistance} onClose={() => select(null)} />
        )}

        {location ? (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Dans un rayon de</p>
              <RadiusSelector value={radiusKm} onChange={setRadiusKm} />
            </div>
            {nearby.loading && <LoadingState label="Recherche spatiale..." />}
            {nearby.error && <ErrorState error={nearby.error} onRetry={nearby.reload} />}
            {nearby.data && !nearby.loading && (
              <>
                <p className="text-sm text-slate-600">
                  <strong className="text-slate-900">{nearby.data.total}</strong> établissement{nearby.data.total > 1 ? 's' : ''} à moins de {radiusKm} km
                  {nearby.data.total > nearby.data.items.length && ` (les ${nearby.data.items.length} plus proches affichés)`}
                </p>
                {nearby.data.items.length === 0 ? (
                  <EmptyState title="Aucun établissement dans ce rayon.">
                    <p>Élargissez le rayon ou changez de catégorie.</p>
                  </EmptyState>
                ) : (
                  <div className="space-y-3">
                    {nearby.data.items.map((f) => (
                      <FacilityListItem
                        key={f.id}
                        facility={f}
                        selected={f.id === selectedId}
                        onShowOnMap={() => showOnMap(f.id)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
            <p className="flex items-center gap-2 font-medium text-slate-800">
              <MapPin className="size-4" aria-hidden="true" /> Trouver les établissements proches
            </p>
            <p className="mt-1">Localisez-vous ou choisissez une ville pour voir la liste.</p>
          </div>
        )}

      </aside>
    </div>
  )
}
