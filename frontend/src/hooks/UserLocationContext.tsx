import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { GeoPoint } from '../types/api'
import { GeolocationFailure, requestPosition, type GeoErrorKind } from './geolocation'

export interface UserLocation extends GeoPoint {
  source: 'gps' | 'manual'
  label: string
  accuracy?: number
}

type Status = 'idle' | 'locating' | 'located' | 'error'

interface UserLocationValue {
  location: UserLocation | null
  status: Status
  errorKind: GeoErrorKind | null
  errorMessage: string | null
  locate: () => Promise<UserLocation | null>
  setManualLocation: (point: GeoPoint, label: string) => void
  clear: () => void
}

const UserLocationContext = createContext<UserLocationValue | null>(null)

/** Position partagée entre les pages. Elle reste dans le navigateur : jamais stockée côté serveur. */
export function UserLocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<UserLocation | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [errorKind, setErrorKind] = useState<GeoErrorKind | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const locate = useCallback(async () => {
    setStatus('locating')
    setErrorKind(null)
    setErrorMessage(null)
    try {
      const pos = await requestPosition()
      const next: UserLocation = { ...pos, source: 'gps', label: 'Ma position' }
      setLocation(next)
      setStatus('located')
      return next
    } catch (err) {
      const failure = err instanceof GeolocationFailure ? err : null
      setErrorKind(failure?.kind ?? 'unavailable')
      setErrorMessage(failure?.message ?? 'Position indisponible.')
      setStatus('error')
      return null
    }
  }, [])

  const setManualLocation = useCallback((point: GeoPoint, label: string) => {
    setLocation({ ...point, source: 'manual', label })
    setStatus('located')
    setErrorKind(null)
    setErrorMessage(null)
  }, [])

  const clear = useCallback(() => {
    setLocation(null)
    setStatus('idle')
  }, [])

  const value = useMemo(
    () => ({ location, status, errorKind, errorMessage, locate, setManualLocation, clear }),
    [location, status, errorKind, errorMessage, locate, setManualLocation, clear],
  )
  return <UserLocationContext.Provider value={value}>{children}</UserLocationContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUserLocation(): UserLocationValue {
  const ctx = useContext(UserLocationContext)
  if (!ctx) throw new Error('useUserLocation doit être utilisé dans UserLocationProvider')
  return ctx
}
