import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('client API', () => {
  it('transmet les paramètres de recherche spatiale', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 })))
    vi.stubGlobal('fetch', fetchMock)
    await api.nearby({ lat: 14.69, lon: -17.44 }, 5, ['pharmacy', 'clinic'])
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/facilities/nearby?lat=14.69&lon=-17.44&radius_km=5&type=pharmacy&type=clinic&limit=50',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    )
  })

  it("remonte le message d'erreur métier (4xx)", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ detail: 'Établissement introuvable' }), { status: 404 })),
    )
    await expect(api.facility(9)).rejects.toMatchObject({ status: 404, message: 'Établissement introuvable' })
  })

  it('masque les détails des erreurs serveur (5xx) et réseau', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Traceback...', { status: 500 })))
    await expect(api.statistics()).rejects.toThrow(/momentanément indisponible/)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    const error = await api.statistics().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })
})
