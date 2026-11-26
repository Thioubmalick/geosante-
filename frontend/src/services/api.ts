import type {
  CommunesResponse,
  CoverageResponse,
  DensityResponse,
  DistributionResponse,
  FacilityDetail,
  FacilityMarker,
  FacilitySummary,
  FacilityType,
  GeoPoint,
  Page,
  Statistics,
  Zone,
  ZoneKind,
} from '../types/api'

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

type ParamValue = string | number | undefined | null | readonly (string | number)[]

export function buildQuery(params: Record<string, ParamValue>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) value.forEach((v) => search.append(key, String(v)))
    else search.append(key, String(value))
  }
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

async function request<T>(path: string, params: Record<string, ParamValue> = {}, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}${buildQuery(params)}`, {
      signal,
      headers: { Accept: 'application/json' },
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, "Impossible de joindre le serveur. Vérifiez votre connexion ou réessayez plus tard.")
  }
  if (!response.ok) {
    let message = `Erreur ${response.status}`
    try {
      const body = (await response.json()) as { detail?: unknown }
      if (typeof body.detail === 'string') message = body.detail
    } catch {
      /* corps non JSON : message générique */
    }
    if (response.status >= 500) message = 'Le service est momentanément indisponible. Réessayez dans un instant.'
    throw new ApiError(response.status, message)
  }
  return (await response.json()) as T
}

export interface FacilityQuery {
  types?: FacilityType[]
  city?: string
  commune?: string
  region?: string
  point?: GeoPoint | null
  radiusKm?: number
  limit?: number
  offset?: number
}

const pointParams = (point?: GeoPoint | null) => (point ? { lat: point.lat, lon: point.lon } : {})

export const api = {
  listFacilities: (q: FacilityQuery, signal?: AbortSignal) =>
    request<Page<FacilitySummary>>(
      '/facilities',
      {
        type: q.types, city: q.city, commune: q.commune, region: q.region,
        ...pointParams(q.point), radius_km: q.point ? q.radiusKm : undefined,
        limit: q.limit, offset: q.offset,
      },
      signal,
    ),
  searchFacilities: (text: string, q: FacilityQuery, signal?: AbortSignal) =>
    request<Page<FacilitySummary>>(
      '/facilities/search',
      { q: text, type: q.types, city: q.city, ...pointParams(q.point), limit: q.limit, offset: q.offset },
      signal,
    ),
  nearby: (point: GeoPoint, radiusKm: number, types: FacilityType[], limit = 50, signal?: AbortSignal) =>
    request<Page<FacilitySummary>>(
      '/facilities/nearby',
      { lat: point.lat, lon: point.lon, radius_km: radiusKm, type: types, limit },
      signal,
    ),
  nearest: (point: GeoPoint, types: FacilityType[], limit = 5, signal?: AbortSignal) =>
    request<FacilitySummary[]>('/facilities/nearest', { lat: point.lat, lon: point.lon, type: types, limit }, signal),
  markers: (q: { types?: FacilityType[]; city?: string }, signal?: AbortSignal) =>
    request<FacilityMarker[]>('/facilities/markers', { type: q.types, city: q.city }, signal),
  facility: (id: number, signal?: AbortSignal) => request<FacilityDetail>(`/facilities/${id}`, {}, signal),
  statistics: (signal?: AbortSignal) => request<Statistics>('/facilities/statistics', {}, signal),
  zones: (kind: ZoneKind, filters: { department?: string; region?: string } = {}, signal?: AbortSignal) =>
    request<Zone[]>('/zones', { kind, ...filters }, signal),
  coverage: (zoneId: number, cellKm: number, types: FacilityType[], signal?: AbortSignal) =>
    request<CoverageResponse>('/analysis/coverage', { zone_id: zoneId, cell_km: cellKm, type: types }, signal),
  distribution: (level: 'region' | 'department', types: FacilityType[], signal?: AbortSignal) =>
    request<DistributionResponse>('/analysis/distribution', { level, type: types }, signal),
  communes: (q: { city?: string; region?: string; types?: FacilityType[] }, signal?: AbortSignal) =>
    request<CommunesResponse>('/analysis/communes', { city: q.city, region: q.region, type: q.types }, signal),
  density: (types: FacilityType[], city?: string, signal?: AbortSignal) =>
    request<DensityResponse>('/analysis/density', { type: types, city }, signal),
}
