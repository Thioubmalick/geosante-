import { describe, expect, it } from 'vitest'
import { buildQuery } from './api'
import { classIndex, COUNT_CLASSES, DISTANCE_CLASSES } from './classify'
import { directionsUrl, displayName, formatDistance, locationLine, UNNAMED_LABEL } from './format'
import { haversineKm } from './geo'

describe('formatage', () => {
  it('affiche les distances en m ou km, en français', () => {
    expect(formatDistance(0.118)).toBe('118 m')
    expect(formatDistance(2.345)).toBe('2,3 km')
    expect(formatDistance(12.6)).toBe('13 km')
    expect(formatDistance(null)).toBe('')
  })

  it('gère les établissements sans nom', () => {
    expect(displayName({ name: null })).toBe(UNNAMED_LABEL)
    expect(displayName({ name: '   ' })).toBe(UNNAMED_LABEL)
    expect(displayName({ name: 'Pharmacie X' })).toBe('Pharmacie X')
  })

  it('compose la ligne de localisation sans répéter commune et ville', () => {
    expect(locationLine({ address: null, commune: 'Thiès', city: 'Thiès' })).toBe('Thiès')
    expect(locationLine({ address: '12 Rue X', commune: 'Médina', city: 'Dakar' })).toBe('12 Rue X, Médina, Dakar')
    expect(locationLine({ address: null, commune: null, city: null })).toMatch(/non renseignée/)
  })

  it("construit le lien d'itinéraire avec ou sans origine", () => {
    const dest = { lat: 14.69, lon: -17.44 }
    expect(directionsUrl(dest)).toBe('https://www.google.com/maps/dir/?api=1&destination=14.69%2C-17.44')
    expect(directionsUrl(dest, { lat: 14.7, lon: -17.45 })).toContain('origin=14.7%2C-17.45')
  })
})

describe('buildQuery', () => {
  it('répète les paramètres multiples et ignore les valeurs vides', () => {
    expect(buildQuery({ type: ['pharmacy', 'hospital'], city: '', lat: 14.5, x: undefined, y: null })).toBe(
      '?type=pharmacy&type=hospital&lat=14.5',
    )
    expect(buildQuery({})).toBe('')
  })

  it('encode les caractères spéciaux', () => {
    expect(buildQuery({ q: "M'bour & Thiès" })).toBe('?q=M%27bour+%26+Thi%C3%A8s')
  })
})

describe('géométrie et classes', () => {
  it('calcule une distance de grand cercle plausible', () => {
    expect(haversineKm({ lat: 14.6928, lon: -17.4467 }, { lat: 14.791, lon: -16.9256 })).toBeCloseTo(57.2, 0)
    expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })).toBe(0)
  })

  it('classe les valeurs dans des intervalles fixes', () => {
    expect(classIndex(0.5, DISTANCE_CLASSES.thresholds)).toBe(0)
    expect(classIndex(3, DISTANCE_CLASSES.thresholds)).toBe(2)
    expect(classIndex(50, DISTANCE_CLASSES.thresholds)).toBe(5)
    expect(DISTANCE_CLASSES.labels).toEqual(['moins de 1 km', '1 à 3 km', '3 à 5 km', '5 à 10 km', '10 à 20 km', '20 km et plus'])
    expect(COUNT_CLASSES.labels).toEqual(['0', '1', '2 à 4', '5 à 9', '10 à 19', '20 et plus'])
    expect(DISTANCE_CLASSES.colors).toHaveLength(6)
  })
})
