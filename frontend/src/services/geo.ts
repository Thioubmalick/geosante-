import type { GeoPoint } from '../types/api'

/** Distance du grand cercle (km), utilisée uniquement pour un affichage indicatif côté client.
 *  Les recherches et tris par distance sont faits par PostGIS (ST_Distance sur l'ellipsoïde). */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371.0088
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}
