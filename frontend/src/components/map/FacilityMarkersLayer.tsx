import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import { useNavigate } from 'react-router-dom'
import L from './plugins'
import { clusterIcon, facilityIcon } from './icons'
import { FACILITY_TYPES } from '../../services/facilityTypes'
import { directionsUrl, locationLine, UNNAMED_LABEL } from '../../services/format'
import type { FacilityMarker, GeoPoint } from '../../types/api'

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
}

/** Contenu de la fenêtre d'information (toutes les valeurs OSM sont échappées). */
export function popupHtml(m: FacilityMarker, origin: GeoPoint | null): string {
  const meta = FACILITY_TYPES[m.facility_type]
  const name = m.name ? escapeHtml(m.name) : `<em style="color:#64748b">${UNNAMED_LABEL}</em>`
  const route = escapeHtml(directionsUrl({ lat: m.latitude, lon: m.longitude }, origin))
  return `
    <div style="min-width:200px;max-width:260px">
      <p style="margin:0;font-weight:600;font-size:14px;color:#0f172a">${name}</p>
      <p style="margin:4px 0 0;display:flex;align-items:center;gap:6px;font-size:12px;color:#334155">
        <span style="display:inline-grid;place-items:center;width:16px;height:16px;border-radius:999px;background:${meta.color};color:#fff;font-weight:700;font-size:10px">${meta.glyph}</span>
        ${meta.label}
      </p>
      <p style="margin:6px 0 0;font-size:12px;color:#475569">${escapeHtml(locationLine(m))}</p>
      <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
        <a href="/etablissements/${m.id}" data-router-link style="padding:5px 9px;border-radius:8px;border:1px solid #e2e8f0;color:#0f172a;font-size:12px;font-weight:500;text-decoration:none">Fiche détaillée</a>
        <a href="${route}" target="_blank" rel="noopener noreferrer" style="padding:5px 9px;border-radius:8px;background:#0f766e;color:#fff;font-size:12px;font-weight:500;text-decoration:none">Itinéraire</a>
      </div>
    </div>`
}

/**
 * Marqueurs regroupés (leaflet.markercluster) : ~2 000 points restent fluides.
 * Clic : ouvre la fenêtre d'information et remonte l'identifiant au panneau latéral.
 */
export function FacilityMarkersLayer({
  markers,
  selectedId,
  onSelect,
  origin = null,
}: {
  markers: FacilityMarker[]
  selectedId: number | null
  onSelect: (id: number) => void
  origin?: GeoPoint | null
}) {
  const map = useMap()
  const navigate = useNavigate()
  const byIdRef = useRef(new Map<number, L.Marker>())
  const groupRef = useRef<L.MarkerClusterGroup | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const originRef = useRef(origin)
  originRef.current = origin

  useEffect(() => {
    const group = L.markerClusterGroup({
      iconCreateFunction: clusterIcon,
      showCoverageOnHover: false,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      chunkedLoading: true,
    })
    const byId = new Map<number, L.Marker>()
    for (const m of markers) {
      const label = m.name ?? UNNAMED_LABEL
      const marker = L.marker([m.latitude, m.longitude], {
        icon: facilityIcon(m.facility_type),
        title: label,
        alt: `${FACILITY_TYPES[m.facility_type].label} : ${label}`,
        keyboard: true,
      })
      marker.bindPopup(() => popupHtml(m, originRef.current), { autoPanPadding: [40, 40] })
      marker.on('click', () => onSelectRef.current(m.id))
      byId.set(m.id, marker)
      group.addLayer(marker)
    }
    map.addLayer(group)
    byIdRef.current = byId
    groupRef.current = group
    return () => {
      map.removeLayer(group)
      groupRef.current = null
    }
  }, [map, markers])

  useEffect(() => {
    const container = map.getContainer()
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest('a[data-router-link]')
      if (link) {
        event.preventDefault()
        navigate(link.getAttribute('href') ?? '/')
      }
    }
    container.addEventListener('click', onClick)
    return () => container.removeEventListener('click', onClick)
  }, [map, navigate])

  useEffect(() => {
    const marker = selectedId !== null ? byIdRef.current.get(selectedId) : undefined
    const data = markers.find((m) => m.id === selectedId)
    if (!marker || !data) return
    marker.setIcon(facilityIcon(data.facility_type, true))
    marker.setZIndexOffset(1000)
    groupRef.current?.zoomToShowLayer(marker, () => marker.openPopup())
    return () => {
      marker.setIcon(facilityIcon(data.facility_type))
      marker.setZIndexOffset(0)
    }
  }, [selectedId, markers])

  return null
}
