import { Flame, Grid3x3, Hexagon, Landmark, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { GeoJSON } from 'react-leaflet'
import type { Layer, PathOptions } from 'leaflet'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip } from '../components/charts/ChartTooltip'
import { BaseMap } from '../components/map/BaseMap'
import { escapeHtml } from '../components/map/FacilityMarkersLayer'
import { HeatLayer } from '../components/map/HeatLayer'
import { FitBounds } from '../components/map/MapControllers'
import { SequentialLegend } from '../components/map/MapLegend'
import { Card, CardHeader, PageHeader } from '../components/ui/Card'
import { TypeFilter } from '../components/ui/Filters'
import { EmptyState, ErrorState, LoadingState, Spinner } from '../components/ui/States'
import { ZoneSelect } from '../components/ui/ZoneSelect'
import { useAsync } from '../hooks/useAsync'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services/api'
import { classIndex, COUNT_CLASSES, DENSITY_CLASSES, DISTANCE_CLASSES } from '../services/classify'
import { formatNumber } from '../services/format'
import type { CommuneProperties, CoverageResponse, FacilityType, Zone } from '../types/api'

type Tab = 'coverage' | 'communes' | 'density' | 'distribution'
const TABS: { id: Tab; label: string; icon: typeof Hexagon }[] = [
  { id: 'coverage', label: 'Zones peu couvertes', icon: Hexagon },
  { id: 'communes', label: 'Par commune', icon: Landmark },
  { id: 'density', label: 'Carte de densité', icon: Flame },
  { id: 'distribution', label: 'Répartition', icon: Grid3x3 },
]

function Summary({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

function zoneBbox(zone: Zone | null) {
  return zone ? zone.bbox : null
}

/* ---------- Couverture : grille hexagonale ---------- */
function CoverageTab() {
  const notify = useToast()
  const [level, setLevel] = useState<'department' | 'region'>('department')
  const [zone, setZone] = useState<Zone | null>(null)
  const [cellKm, setCellKm] = useState(2)
  const [types, setTypes] = useState<FacilityType[]>(['pharmacy'])
  const [result, setResult] = useState<CoverageResponse | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const run = async () => {
    if (!zone) return
    setRunning(true)
    setError(null)
    try {
      const data = await api.coverage(zone.id, cellKm, types)
      setResult(data)
      notify(`Analyse terminée : ${data.summary.cell_count} cellules calculées.`, 'success')
    } catch (err) {
      setError(err as Error)
    } finally {
      setRunning(false)
    }
  }

  const style = (feature?: GeoJSON.Feature): PathOptions => {
    const km = (feature?.properties as { nearest_km: number | null } | undefined)?.nearest_km
    const color = km == null ? '#e5e7eb' : DISTANCE_CLASSES.colors[classIndex(km, DISTANCE_CLASSES.thresholds)]
    return { color: '#ffffff', weight: 0.6, fillColor: color, fillOpacity: 0.72 }
  }
  const onEach = (feature: GeoJSON.Feature, layer: Layer) => {
    const p = feature.properties as { facility_count: number; nearest_km: number | null }
    layer.bindTooltip(
      `<strong>${p.facility_count}</strong> établissement(s) dans la cellule<br/>Le plus proche du centre : <strong>${p.nearest_km ?? '-'} km</strong>`,
      { sticky: true },
    )
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-4 md:grid-cols-[auto_1fr_auto_auto] md:items-end">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-600">Échelle</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(['department', 'region'] as const).map((l) => (
                <button key={l} type="button" onClick={() => { setLevel(l); setZone(null) }}
                  className={`rounded-md px-3 py-1 text-sm font-medium ${level === l ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
                  {l === 'department' ? 'Département' : 'Région'}
                </button>
              ))}
            </div>
          </div>
          <ZoneSelect id="coverage-zone" kind={level} label="Zone" placeholder="Choisir une zone..." value={zone?.id ?? null} onChange={setZone} />
          <div className="flex flex-col gap-1">
            <label htmlFor="cell" className="text-xs font-medium text-slate-600">Taille des hexagones</label>
            <select id="cell" value={cellKm} onChange={(e) => setCellKm(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm">
              {[0.5, 1, 2, 3, 5, 10].map((v) => <option key={v} value={v}>{formatNumber(v, 1)} km de rayon</option>)}
            </select>
          </div>
          <button type="button" onClick={run} disabled={!zone || running}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50">
            {running ? <Spinner className="size-4 text-white" /> : <Play className="size-4" aria-hidden="true" />}
            {running ? 'Calcul...' : "Lancer l'analyse"}
          </button>
        </div>
        <div className="mt-4"><TypeFilter value={types} onChange={setTypes} size="sm" /></div>
      </Card>

      {error && <ErrorState error={error} />}
      {!result && !error && !running && (
        <EmptyState title="Choisissez une zone puis lancez l'analyse.">
        </EmptyState>
      )}

      {result && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Summary label="Cellules analysées" value={formatNumber(result.summary.cell_count)} hint={`${result.summary.zone}, rayon ${formatNumber(result.summary.cell_size_km, 1)} km`} />
            <Summary label="Cellules sans établissement" value={formatNumber(result.summary.empty_cells)}
              hint={`${formatNumber((result.summary.empty_cells / Math.max(result.summary.cell_count, 1)) * 100, 0)} % des cellules`} />
            <Summary label="Distance médiane au plus proche" value={result.summary.median_nearest_km != null ? `${formatNumber(result.summary.median_nearest_km, 1)} km` : '-'}
              hint={`maximum : ${result.summary.max_nearest_km != null ? formatNumber(result.summary.max_nearest_km, 1) : '-'} km`} />
            <Summary label="Cellules à plus de 5 km" value={formatNumber(result.summary.cells_beyond_5km)} hint={`${result.summary.facilities_in_zone} établissement(s) dans la zone`} />
          </div>
          <Card className="relative h-[520px] overflow-hidden">
            <BaseMap className="h-full w-full">
              <GeoJSON key={JSON.stringify(result.summary)} data={result.grid as unknown as GeoJSON.FeatureCollection} style={style} onEachFeature={onEach} />
              <FitBounds bbox={zoneBbox(zone)} />
            </BaseMap>
            <div className="pointer-events-none absolute right-3 bottom-6 z-[1000]">
              <SequentialLegend title="Distance au plus proche" colors={DISTANCE_CLASSES.colors} labels={DISTANCE_CLASSES.labels} />
            </div>
          </Card>
        </>
      )}
    </div>
  )
}

/* ---------- Par commune ---------- */
function CommunesTab() {
  const [department, setDepartment] = useState<Zone | null>(null)
  const [types, setTypes] = useState<FacilityType[]>([])
  const [metric, setMetric] = useState<'count' | 'density'>('count')
  const { data, loading, error, reload } = useAsync(
    department ? (signal) => api.communes({ city: department.name, types }, signal) : null,
    [department?.name, types.join(',')],
  )
  const classes = metric === 'count' ? COUNT_CLASSES : DENSITY_CLASSES
  const style = (feature?: GeoJSON.Feature): PathOptions => {
    const p = feature?.properties as CommuneProperties
    const v = metric === 'count' ? p.facility_count : p.density_per_100km2
    return { color: '#ffffff', weight: 1.5, fillColor: classes.colors[classIndex(v, classes.thresholds)], fillOpacity: 0.75 }
  }
  const onEach = (feature: GeoJSON.Feature, layer: Layer) => {
    const p = feature.properties as CommuneProperties
    layer.bindTooltip(
      `<strong>${escapeHtml(p.name)}</strong><br/>${p.facility_count} établissement(s)<br/>${formatNumber(p.area_km2, 1)} km², ${formatNumber(p.density_per_100km2, 1)} pour 100 km²`,
      { sticky: true },
    )
  }
  const rows = useMemo(() => [...(data?.communes.features ?? [])].map((f) => f.properties).sort((a, b) => b.facility_count - a.facility_count), [data])

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <ZoneSelect id="communes-dept" label="Ville (département)" placeholder="Choisir une ville..." value={department?.id ?? null} onChange={setDepartment} />
          <div className="inline-flex rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Indicateur">
            {([['count', 'Nombre'], ['density', 'Densité / 100 km²']] as const).map(([m, label]) => (
              <button key={m} type="button" role="radio" aria-checked={metric === m} onClick={() => setMetric(m)}
                className={`rounded-md px-3 py-1 text-sm font-medium ${metric === m ? 'bg-white shadow-sm' : 'text-slate-600'}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="mt-4"><TypeFilter value={types} onChange={setTypes} size="sm" /></div>
      </Card>
      {!department && <EmptyState title="Choisissez une ville pour afficher ses communes." />}
      {loading && <LoadingState label="Agrégation spatiale par commune..." />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && !loading && (
        data.communes.features.length === 0 ? (
          <EmptyState title="Aucune limite communale OSM disponible pour cette ville." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card className="relative h-[480px] overflow-hidden">
              <BaseMap className="h-full w-full">
                <GeoJSON key={`${department?.id}-${types.join()}-${metric}`} data={data.communes as unknown as GeoJSON.FeatureCollection} style={style} onEachFeature={onEach} />
                <FitBounds bbox={zoneBbox(department)} />
              </BaseMap>
              <div className="pointer-events-none absolute right-3 bottom-6 z-[1000]">
                <SequentialLegend title={metric === 'count' ? 'Établissements' : 'Pour 100 km²'} colors={classes.colors} labels={classes.labels} />
              </div>
            </Card>
            <Card>
              <CardHeader title={`${rows.length} communes`} />
              <div className="max-h-[400px] overflow-auto px-4 pb-4">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white text-left text-xs text-slate-500">
                    <tr><th className="py-2 font-medium">Commune</th><th className="py-2 text-right font-medium">Nb</th><th className="py-2 text-right font-medium">km²</th><th className="py-2 text-right font-medium">/100 km²</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5 text-slate-900">{r.name}</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">{r.facility_count}</td>
                        <td className="py-1.5 text-right text-slate-600 tabular-nums">{formatNumber(r.area_km2, 1)}</td>
                        <td className="py-1.5 text-right text-slate-600 tabular-nums">{formatNumber(r.density_per_100km2, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )
      )}
    </div>
  )
}

/* ---------- Densité ---------- */
function DensityTab() {
  const [types, setTypes] = useState<FacilityType[]>([])
  const [city, setCity] = useState<Zone | null>(null)
  const { data, loading, error, reload } = useAsync((signal) => api.density(types, city?.name, signal), [types.join(','), city?.name])
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-4 md:grid-cols-[1fr_2fr] md:items-end">
          <ZoneSelect id="density-city" label="Ville (facultatif)" placeholder="Tout le Sénégal" value={city?.id ?? null} onChange={setCity} />
          <TypeFilter value={types} onChange={setTypes} size="sm" />
        </div>
      </Card>
      {error && <ErrorState error={error} onRetry={reload} />}
      <Card className="relative h-[540px] overflow-hidden">
        <BaseMap className="h-full w-full">
          {data && <HeatLayer points={data.points} />}
          <FitBounds bbox={zoneBbox(city)} />
        </BaseMap>
        {loading && (
          <div className="absolute top-3 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm shadow"><Spinner className="size-4" /> Calcul...</div>
        )}
        {data && (
          <p className="absolute right-3 bottom-6 z-[1000] rounded-xl bg-white/95 px-3 py-2 text-xs text-slate-700 shadow ring-1 ring-slate-200">
            {formatNumber(data.count)} établissements
          </p>
        )}
      </Card>
    </div>
  )
}

/* ---------- Répartition ---------- */
function DistributionTab() {
  const [level, setLevel] = useState<'region' | 'department'>('region')
  const [types, setTypes] = useState<FacilityType[]>([])
  const { data, loading, error, reload } = useAsync((signal) => api.distribution(level, types, signal), [level, types.join(',')])
  const chart = (data?.items ?? []).slice(0, 15).map((i) => ({ name: i.name, density: i.density_per_1000km2 }))
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['region', 'department'] as const).map((l) => (
              <button key={l} type="button" onClick={() => setLevel(l)} className={`rounded-md px-3 py-1 text-sm font-medium ${level === l ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
                {l === 'region' ? 'Régions' : 'Départements'}
              </button>
            ))}
          </div>
          <TypeFilter value={types} onChange={setTypes} size="sm" />
        </div>
      </Card>
      {loading && <LoadingState />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && !loading && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Densité d'établissements" description="Établissements pour 1 000 km²" />
            <div className="p-4">
              <ResponsiveContainer width="100%" height={Math.max(260, chart.length * 26 + 40)}>
                <BarChart data={chart} layout="vertical" margin={{ left: 8, right: 24 }} barCategoryGap={6}>
                  <CartesianGrid horizontal={false} stroke="#e5e7eb" />
                  <XAxis type="number" scale="sqrt" tick={{ fontSize: 12, fill: '#52514e' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={110} interval={0} tick={{ fontSize: 12, fill: '#52514e' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip unit=" / 1 000 km²" />} cursor={{ fill: '#f1f5f9' }} />
                  <Bar dataKey="density" name="Densité" fill="#2a78d6" radius={[0, 4, 4, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <CardHeader title="Détail par zone" />
            <div className="max-h-[520px] overflow-auto px-4 pb-4">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white text-left text-xs text-slate-500">
                  <tr><th className="py-2 font-medium">Zone</th><th className="py-2 text-right font-medium">Établ.</th><th className="py-2 text-right font-medium">Surface (km²)</th><th className="py-2 text-right font-medium">/1 000 km²</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((i) => (
                    <tr key={i.id}>
                      <td className="py-1.5 text-slate-900">{i.name}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">{i.count}</td>
                      <td className="py-1.5 text-right text-slate-600 tabular-nums">{formatNumber(i.area_km2)}</td>
                      <td className="py-1.5 text-right text-slate-600 tabular-nums">{formatNumber(i.density_per_1000km2, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

export default function AnalysisPage() {
  const [tab, setTab] = useState<Tab>('coverage')
  return (
    <div>
      <PageHeader
        title="Analyse spatiale"
        description="Couverture, communes, densité et répartition des établissements."
      />
      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === id ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
            <Icon className="size-4" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      {tab === 'coverage' && <CoverageTab />}
      {tab === 'communes' && <CommunesTab />}
      {tab === 'density' && <DensityTab />}
      {tab === 'distribution' && <DistributionTab />}
    </div>
  )
}
