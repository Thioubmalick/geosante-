import type { GeoPoint } from '../types/api'

export type GeoErrorKind = 'denied' | 'unavailable' | 'timeout' | 'unsupported'

export class GeolocationFailure extends Error {
  readonly kind: GeoErrorKind
  constructor(kind: GeoErrorKind, message: string) {
    super(message)
    this.kind = kind
  }
}

export const GEO_MESSAGES: Record<GeoErrorKind, string> = {
  denied: "Accès à la position refusé. Vous pouvez choisir une ville manuellement.",
  unavailable: "Position indisponible. Vérifiez que la localisation est activée, ou choisissez une ville.",
  timeout: "La localisation a pris trop de temps. Réessayez ou choisissez une ville.",
  unsupported: "Votre navigateur ne permet pas la géolocalisation. Choisissez une ville.",
}

export interface LocatedPosition extends GeoPoint {
  accuracy: number
}

/** Demande la position GPS au navigateur (avec autorisation de l'utilisateur). */
export function requestPosition(geo: Geolocation | undefined = navigator.geolocation): Promise<LocatedPosition> {
  return new Promise((resolve, reject) => {
    if (!geo) {
      reject(new GeolocationFailure('unsupported', GEO_MESSAGES.unsupported))
      return
    }
    geo.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => {
        const kind: GeoErrorKind =
          err.code === err.PERMISSION_DENIED ? 'denied' : err.code === err.TIMEOUT ? 'timeout' : 'unavailable'
        reject(new GeolocationFailure(kind, GEO_MESSAGES[kind]))
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  })
}
