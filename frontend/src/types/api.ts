export type FacilityType = 'pharmacy' | 'hospital' | 'clinic' | 'medical_centre'

export interface FacilitySummary {
  id: number
  name: string | null
  facility_type: FacilityType
  facility_type_label: string
  address: string | null
  city: string | null
  commune: string | null
  region: string | null
  phone: string | null
  website: string | null
  latitude: number
  longitude: number
  distance_km: number | null
}

export interface FacilityDetail extends FacilitySummary {
  opening_hours: string | null
  operator: string | null
  osm_type: 'node' | 'way' | 'relation'
  osm_id: number
  osm_url: string
  source: string
  extra_tags: Record<string, string>
  is_active: boolean
  last_seen_at: string
  updated_at: string
}

export interface FacilityMarker {
  id: number
  name: string | null
  facility_type: FacilityType
  address: string | null
  commune: string | null
  city: string | null
  latitude: number
  longitude: number
}

export interface Page<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface AreaCount {
  name: string
  count: number
  by_type: Partial<Record<FacilityType, number>>
}

export interface Statistics {
  total: number
  by_type: { facility_type: FacilityType; label: string; count: number }[]
  by_city: AreaCount[]
  by_region: AreaCount[]
  completeness: {
    with_name: number
    with_phone: number
    with_address: number
    with_website: number
    with_opening_hours: number
  }
  last_sync: { finished_at: string | null; osm_timestamp: string | null } | null
  source: string
  disclaimer: string
}

export type ZoneKind = 'region' | 'department' | 'commune'

export interface Zone {
  id: number
  name: string
  kind: ZoneKind
  department: string | null
  region: string | null
  area_km2: number
  facility_count: number
  center_lat: number
  center_lon: number
  bbox: [number, number, number, number]
}

export interface GeoJsonFeature<P> {
  type: 'Feature'
  geometry: GeoJSON.Geometry
  properties: P
}

export interface FeatureCollection<P> {
  type: 'FeatureCollection'
  features: GeoJsonFeature<P>[]
}

export interface CoverageResponse {
  summary: {
    zone: string
    cell_size_km: number
    cell_count: number
    empty_cells: number
    facilities_in_zone: number
    median_nearest_km: number | null
    max_nearest_km: number | null
    cells_beyond_5km: number
  }
  grid: FeatureCollection<{ facility_count: number; nearest_km: number | null }>
  disclaimer: string
}

export interface DistributionItem {
  id: number
  name: string
  area_km2: number
  count: number
  density_per_1000km2: number
  by_type: Partial<Record<FacilityType, number>>
}

export interface DistributionResponse {
  level: 'region' | 'department'
  items: DistributionItem[]
  disclaimer: string
}

export interface CommuneProperties {
  id: number
  name: string
  area_km2: number
  facility_count: number
  density_per_100km2: number
}

export interface CommunesResponse {
  communes: FeatureCollection<CommuneProperties>
  disclaimer: string
}

export interface DensityResponse {
  points: [number, number][]
  count: number
}

export interface GeoPoint {
  lat: number
  lon: number
}
