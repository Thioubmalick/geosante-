import { useEffect } from 'react'
import { Circle, Marker, Tooltip, useMap } from 'react-leaflet'
import type { UserLocation } from '../../hooks/UserLocationContext'
import { userIcon } from './icons'

/** Recentre la carte quand la cible change. */
export function FlyTo({ lat, lon, zoom = 15 }: { lat: number; lon: number; zoom?: number }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo([lat, lon], Math.max(map.getZoom(), zoom), { duration: 0.8 })
  }, [map, lat, lon, zoom])
  return null
}

export function FitBounds({ bbox }: { bbox: [number, number, number, number] | null }) {
  const map = useMap()
  useEffect(() => {
    if (!bbox) return
    const [west, south, east, north] = bbox
    map.fitBounds([
      [south, west],
      [north, east],
    ], { padding: [20, 20] })
  }, [map, bbox])
  return null
}

/** Position de l'utilisateur, précision GPS et rayon de recherche. */
export function UserLocationLayer({ location, radiusKm }: { location: UserLocation; radiusKm?: number }) {
  return (
    <>
      {location.accuracy !== undefined && location.accuracy < 2000 && (
        <Circle
          center={[location.lat, location.lon]}
          radius={location.accuracy}
          pathOptions={{ color: '#0f766e', weight: 1, fillOpacity: 0.08 }}
        />
      )}
      {radiusKm !== undefined && (
        <Circle
          center={[location.lat, location.lon]}
          radius={radiusKm * 1000}
          pathOptions={{ color: '#0f766e', weight: 2, dashArray: '6 6', fillOpacity: 0.04 }}
        />
      )}
      <Marker position={[location.lat, location.lon]} icon={userIcon} zIndexOffset={2000}>
        <Tooltip direction="top" offset={[0, -10]}>
          {location.label}
        </Tooltip>
      </Marker>
    </>
  )
}
