// markercluster et heat ont besoin de window.L
import L from 'leaflet'

declare global {
  interface Window {
    L: typeof L
  }
}
window.L = L

export default L
