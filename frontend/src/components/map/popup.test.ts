import { describe, expect, it } from 'vitest'
import { escapeHtml, popupHtml } from './FacilityMarkersLayer'

describe("fenêtre d'information", () => {
  it("échappe les données OSM (pas d'injection HTML)", () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;')
    const html = popupHtml(
      {
        id: 7,
        name: '<script>x</script>',
        facility_type: 'hospital',
        address: 'A & B',
        commune: null,
        city: 'Dakar',
        latitude: 14.7,
        longitude: -17.4,
      },
      null,
    )
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('A &amp; B, Dakar')
    expect(html).toContain('href="/etablissements/7"')
    expect(html).toContain('Hôpital')
  })

  it('signale un établissement sans nom', () => {
    const html = popupHtml(
      { id: 1, name: null, facility_type: 'pharmacy', address: null, commune: null, city: null, latitude: 0, longitude: 0 },
      null,
    )
    expect(html).toContain('Établissement sans nom')
  })
})
