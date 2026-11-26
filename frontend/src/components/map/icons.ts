import L from './leafletSetup'
import { FACILITY_TYPES } from '../../services/facilityTypes'
import type { FacilityType } from '../../types/api'

const cache = new Map<string, L.DivIcon>()

export function facilityIcon(type: FacilityType, active = false): L.DivIcon {
  const key = `${type}-${active}`
  let icon = cache.get(key)
  if (!icon) {
    const meta = FACILITY_TYPES[type]
    icon = L.divIcon({
      className: '',
      html: `<div class="facility-pin${active ? ' facility-pin--active' : ''}" style="background:${meta.color}" aria-label="${meta.label}">${meta.glyph}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -14],
    })
    cache.set(key, icon)
  }
  return icon
}

export const userIcon = L.divIcon({ className: '', html: '<div class="user-pin"></div>', iconSize: [18, 18], iconAnchor: [9, 9] })

export function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount()
  const size = count < 10 ? 32 : count < 100 ? 38 : 46
  return L.divIcon({
    className: '',
    html: `<div class="cluster-pin" style="width:${size}px;height:${size}px">${count}</div>`,
    iconSize: [size, size],
  })
}
