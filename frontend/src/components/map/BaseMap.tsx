import type { ReactNode } from 'react'
import { MapContainer, ScaleControl, TileLayer } from 'react-leaflet'
import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet'

export const SENEGAL_BOUNDS: LatLngBoundsExpression = [
  [12.3, -17.6],
  [16.7, -11.3],
]

export function BaseMap({
  children,
  className = 'h-full w-full',
  center,
  zoom,
}: {
  children?: ReactNode
  className?: string
  center?: LatLngExpression
  zoom?: number
}) {
  return (
    <MapContainer
      className={className}
      {...(center ? { center, zoom: zoom ?? 15 } : { bounds: SENEGAL_BOUNDS })}
      scrollWheelZoom
      preferCanvas
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">contributeurs OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ScaleControl imperial={false} position="bottomleft" />
      {children}
    </MapContainer>
  )
}
