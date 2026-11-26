import { SEQUENTIAL_BLUE } from './facilityTypes'

export interface ClassBreaks {
  /** bornes supérieures (exclues) de chaque classe, la dernière classe est ouverte */
  thresholds: number[]
  colors: string[]
  labels: string[]
}

/** Classes à seuils fixes (lisibles et comparables d'une zone à l'autre). */
export function makeClasses(thresholds: number[], format: (lo: number, hi: number | null) => string): ClassBreaks {
  const colors = SEQUENTIAL_BLUE.slice(0, thresholds.length + 1)
  const labels = thresholds.map((hi, i) => format(i === 0 ? 0 : thresholds[i - 1], hi))
  labels.push(format(thresholds[thresholds.length - 1], null))
  return { thresholds, colors, labels }
}

export function classIndex(value: number, thresholds: number[]): number {
  const index = thresholds.findIndex((t) => value < t)
  return index === -1 ? thresholds.length : index
}

export const DISTANCE_CLASSES = makeClasses([1, 3, 5, 10, 20], (lo, hi) =>
  hi === null ? `${lo} km et plus` : lo === 0 ? `moins de ${hi} km` : `${lo} à ${hi} km`,
)

export const COUNT_CLASSES = makeClasses([1, 2, 5, 10, 20], (lo, hi) =>
  hi === null ? `${lo} et plus` : hi - lo === 1 ? `${lo}` : `${lo} à ${hi - 1}`,
)

export const DENSITY_CLASSES = makeClasses([1, 5, 20, 100, 500], (lo, hi) =>
  hi === null ? `${lo} et plus` : lo === 0 ? `moins de ${hi}` : `${lo} à ${hi}`,
)
