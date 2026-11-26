import type { FacilitySummary, GeoPoint } from '../types/api'

export const UNNAMED_LABEL = 'Établissement sans nom'

export function displayName(facility: Pick<FacilitySummary, 'name'>): string {
  return facility.name?.trim() || UNNAMED_LABEL
}

export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined || Number.isNaN(km)) return ''
  if (km < 1) return `${Math.round(km * 1000)} m`
  return `${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: digits })
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-'
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
}

/** Itinéraire via Google Maps (service externe) ; l'origine est la position de l'utilisateur si connue. */
export function directionsUrl(destination: GeoPoint, origin?: GeoPoint | null): string {
  const params = new URLSearchParams({ api: '1', destination: `${destination.lat},${destination.lon}` })
  if (origin) params.set('origin', `${origin.lat},${origin.lon}`)
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

export function osmMapUrl(point: GeoPoint, zoom = 18): string {
  return `https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lon}#map=${zoom}/${point.lat}/${point.lon}`
}

export function locationLine(f: Pick<FacilitySummary, 'address' | 'commune' | 'city'>): string {
  const parts = [f.address, f.commune, f.city !== f.commune ? f.city : null].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Adresse non renseignée'
}
