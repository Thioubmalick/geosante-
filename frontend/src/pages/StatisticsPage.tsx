import { Table2, BarChart3 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip } from '../components/charts/ChartTooltip'
import { StatTiles } from '../components/StatTiles'
import { Card, CardHeader, PageHeader } from '../components/ui/Card'
import { ErrorState, LoadingState } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { FACILITY_TYPES, FACILITY_TYPE_ORDER } from '../services/facilityTypes'
import { formatDate, formatNumber } from '../services/format'
import type { AreaCount, Statistics } from '../types/api'

const AXIS = { fontSize: 12, fill: '#52514e' }
const GRID = '#e5e7eb'
const SINGLE_SERIES = '#2a78d6'

function ViewToggle({ table, onChange }: { table: boolean; onChange: (table: boolean) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Mode d'affichage">
      {([
        [false, 'Graphique', BarChart3],
        [true, 'Tableau', Table2],
      ] as const).map(([value, label, Icon]) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={table === value}
          onClick={() => onChange(value)}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${table === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
        >
          <Icon className="size-3.5" aria-hidden="true" /> {label}
        </button>
      ))}
    </div>
  )
}

function AreaTable({ rows, areaLabel }: { rows: AreaCount[]; areaLabel: string }) {
  return (
    <div className="max-h-[480px] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white text-left text-xs text-slate-500">
          <tr>
            <th className="py-2 pr-3 font-medium">{areaLabel}</th>
            {FACILITY_TYPE_ORDER.map((t) => (
              <th key={t} className="px-2 py-2 text-right font-medium">{FACILITY_TYPES[t].plural}</th>
            ))}
            <th className="py-2 pl-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-1.5 pr-3 text-slate-900">{r.name}</td>
              {FACILITY_TYPE_ORDER.map((t) => (
                <td key={t} className="px-2 py-1.5 text-right text-slate-700 tabular-nums">{r.by_type[t] ?? 0}</td>
              ))}
              <td className="py-1.5 pl-2 text-right font-semibold text-slate-900 tabular-nums">{r.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TypeChart({ stats }: { stats: Statistics }) {
  const data = stats.by_type.map((t) => ({
    name: FACILITY_TYPES[t.facility_type].plural,
    count: t.count,
    color: FACILITY_TYPES[t.facility_type].color,
    label: `${formatNumber(t.count)} (${formatNumber((t.count / Math.max(stats.total, 1)) * 100, 1)} %)`,
  }))
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 110, top: 4, bottom: 4 }} barCategoryGap={14}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={AXIS} width={130} axisLine={false} tickLine={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
        <Bar dataKey="count" name="Établissements" radius={[0, 4, 4, 0]} maxBarSize={28}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
          <LabelList dataKey="label" position="right" style={{ fontSize: 12, fill: '#0b0b0b' }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Légende HTML : ordre de l'empilement, texte en encre neutre, pastille colorée. */
function TypeLegend() {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
      {FACILITY_TYPE_ORDER.map((t) => (
        <li key={t} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: FACILITY_TYPES[t].color }} aria-hidden="true" />
          {FACILITY_TYPES[t].plural}
        </li>
      ))}
    </ul>
  )
}

function StackedAreaChart({ rows }: { rows: AreaCount[] }) {
  const data = rows.map((r) => ({ name: r.name, ...Object.fromEntries(FACILITY_TYPE_ORDER.map((t) => [t, r.by_type[t] ?? 0])) }))
  return (
    <>
    <TypeLegend />
    <ResponsiveContainer width="100%" height={Math.max(260, rows.length * 30 + 60)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }} barCategoryGap={8}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={AXIS} width={110} axisLine={false} tickLine={false} interval={0} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
        {FACILITY_TYPE_ORDER.map((t, i) => (
          <Bar
            key={t}
            dataKey={t}
            name={FACILITY_TYPES[t].plural}
            stackId="types"
            fill={FACILITY_TYPES[t].color}
            stroke="#ffffff"
            strokeWidth={2}
            radius={i === FACILITY_TYPE_ORDER.length - 1 ? [0, 4, 4, 0] : 0}
            maxBarSize={22}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
    </>
  )
}

function CompletenessChart({ stats }: { stats: Statistics }) {
  const c = stats.completeness
  const total = Math.max(stats.total, 1)
  const data = [
    ['Nom', c.with_name],
    ['Horaires', c.with_opening_hours],
    ['Adresse', c.with_address],
    ['Téléphone', c.with_phone],
    ['Site web', c.with_website],
  ].map(([name, n]) => ({ name, pct: Math.round(((n as number) / total) * 1000) / 10, label: `${formatNumber(((n as number) / total) * 100, 1)} %` }))
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 60, top: 4, bottom: 4 }} barCategoryGap={12}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" domain={[0, 100]} tick={AXIS} axisLine={false} tickLine={false} unit=" %" />
        <YAxis type="category" dataKey="name" tick={AXIS} width={90} axisLine={false} tickLine={false} />
        <Tooltip content={<ChartTooltip unit=" %" />} cursor={{ fill: '#f1f5f9' }} />
        <Bar dataKey="pct" name="Renseigné" fill={SINGLE_SERIES} radius={[0, 4, 4, 0]} maxBarSize={22}>
          <LabelList dataKey="label" position="right" style={{ fontSize: 12, fill: '#0b0b0b' }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function StatisticsPage() {
  const { data, loading, error, reload } = useAsync((signal) => api.statistics(signal), [])
  const [regionTable, setRegionTable] = useState(false)
  const [cityTable, setCityTable] = useState(false)
  const topCities = useMemo(() => data?.by_city.slice(0, 15) ?? [], [data])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description={
          data?.last_sync
            ? `Données du ${formatDate(data.last_sync.osm_timestamp ?? data.last_sync.finished_at)}`
            : undefined
        }
      />
      {error && <ErrorState error={error} onRetry={reload} />}
      <StatTiles stats={data} loading={loading} />
      {loading && <LoadingState label="Calcul des statistiques..." />}

      {data && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Répartition par catégorie"  />
              <div className="p-4"><TypeChart stats={data} /></div>
            </Card>
            <Card>
              <CardHeader title="Complétude des informations" description="Part des fiches renseignées" />
              <div className="p-4"><CompletenessChart stats={data} /></div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Répartition par région"
              description="Établissements par catégorie"
              action={<ViewToggle table={regionTable} onChange={setRegionTable} />}
            />
            <div className="p-4">{regionTable ? <AreaTable rows={data.by_region} areaLabel="Région" /> : <StackedAreaChart rows={data.by_region} />}</div>
          </Card>

          <Card>
            <CardHeader
              title="Répartition par ville (département)"
              description={cityTable ? `${data.by_city.length} départements` : '15 premiers départements'}
              action={<ViewToggle table={cityTable} onChange={setCityTable} />}
            />
            <div className="p-4">{cityTable ? <AreaTable rows={data.by_city} areaLabel="Ville (département)" /> : <StackedAreaChart rows={topCities} />}</div>
          </Card>

        </>
      )}
    </div>
  )
}
