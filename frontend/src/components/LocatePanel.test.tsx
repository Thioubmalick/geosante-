import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../hooks/ToastContext'
import { UserLocationProvider, useUserLocation } from '../hooks/UserLocationContext'
import { LocatePanel } from './LocatePanel'

const ZONES = [
  { id: 1, name: 'Dakar', kind: 'department', department: null, region: 'Dakar', area_km2: 80, facility_count: 448,
    center_lat: 14.69, center_lon: -17.45, bbox: [-17.5, 14.6, -17.4, 14.8] },
  { id: 2, name: 'Thiès', kind: 'department', department: null, region: 'Thiès', area_km2: 1600, facility_count: 60,
    center_lat: 14.79, center_lon: -16.93, bbox: [-17, 14.6, -16.7, 15] },
]

function LocationProbe() {
  const { location } = useUserLocation()
  return <p data-testid="probe">{location ? `${location.source}:${location.label}:${location.lat}` : 'aucune'}</p>
}

function setup() {
  return render(
    <ToastProvider>
      <UserLocationProvider>
        <LocatePanel />
        <LocationProbe />
      </UserLocationProvider>
    </ToastProvider>,
  )
}

function mockGeolocation(impl: (success: PositionCallback, error: PositionErrorCallback) => void) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: vi.fn((s: PositionCallback, e: PositionErrorCallback) => impl(s, e)) },
  })
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.startsWith('/api/zones')
        ? new Response(JSON.stringify(ZONES), { status: 200 })
        : new Response('{}', { status: 404 }),
    ),
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('LocatePanel', () => {
  it('utilise la position GPS quand elle est autorisée', async () => {
    mockGeolocation((success) =>
      success({ coords: { latitude: 14.7, longitude: -17.4, accuracy: 25 } } as GeolocationPosition),
    )
    setup()
    await userEvent.click(screen.getByRole('button', { name: /me localiser/i }))
    expect(await screen.findByText('Position GPS active')).toBeInTheDocument()
    expect(screen.getByTestId('probe')).toHaveTextContent('gps:Ma position:14.7')
    expect(await screen.findByText(/précision ± 25 m/)).toBeInTheDocument()
  })

  it('propose une recherche manuelle par ville si la géolocalisation est refusée', async () => {
    mockGeolocation((_s, error) =>
      error({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'denied' } as GeolocationPositionError),
    )
    setup()
    await userEvent.click(screen.getByRole('button', { name: /me localiser/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/refusé/)
    const select = await screen.findByLabelText('Ville (département)')
    await waitFor(() => expect(select).not.toBeDisabled())
    await userEvent.selectOptions(select, '2')
    expect(screen.getByTestId('probe')).toHaveTextContent('manual:Thiès:14.79')
    expect(fetch).toHaveBeenCalledWith('/api/zones?kind=department', expect.anything())
  })
})
