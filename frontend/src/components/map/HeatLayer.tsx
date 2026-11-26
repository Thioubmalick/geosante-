import type { Layer } from 'leaflet'
import { HeatLayer as LeafletHeatLayer } from 'leaflet.heat'
import { useEffect } from 'react'
import { useMap } from 'react-leaflet'

const GRADIENT = { 0.2: '#9ec5f4', 0.4: '#6da7ec', 0.6: '#3987e5', 0.8: '#1c5cab', 1.0: '#0d366b' }

export function HeatLayer({ points, radius = 22 }: { points: [number, number][]; radius?: number }) {
  const map = useMap()
  useEffect(() => {
    if (!points.length) return
    // les types de leaflet.heat visent Leaflet 2
    const layer = new LeafletHeatLayer(points, {
      radius,
      blur: 18,
      maxZoom: 14,
      minOpacity: 0.3,
      gradient: GRADIENT,
    }) as unknown as Layer
    map.addLayer(layer)
    return () => {
      map.removeLayer(layer)
    }
  }, [map, points, radius])
  return null
}
