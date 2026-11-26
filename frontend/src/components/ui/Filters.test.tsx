import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { FacilityType } from '../../types/api'
import { RadiusSelector, TypeFilter } from './Filters'

function Harness() {
  const [types, setTypes] = useState<FacilityType[]>([])
  const [radius, setRadius] = useState(3)
  return (
    <>
      <TypeFilter value={types} onChange={setTypes} />
      <RadiusSelector value={radius} onChange={setRadius} />
      <output data-testid="state">{`${types.join(',')}|${radius}`}</output>
    </>
  )
}

describe('filtres', () => {
  it('sélectionne et désélectionne des catégories, « Tous » réinitialise', async () => {
    render(<Harness />)
    const state = screen.getByTestId('state')
    await userEvent.click(screen.getByRole('button', { name: /pharmacies/i }))
    await userEvent.click(screen.getByRole('button', { name: /hôpitaux/i }))
    expect(state).toHaveTextContent('pharmacy,hospital|3')
    expect(screen.getByRole('button', { name: /pharmacies/i })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: /pharmacies/i }))
    expect(state).toHaveTextContent('hospital|3')
    await userEvent.click(screen.getByRole('button', { name: 'Tous' }))
    expect(state).toHaveTextContent('|3')
  })

  it('propose les rayons 1, 3, 5 et 10 km', async () => {
    render(<Harness />)
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['1 km', '3 km', '5 km', '10 km'])
    await userEvent.click(screen.getByRole('radio', { name: '10 km' }))
    expect(screen.getByTestId('state')).toHaveTextContent('|10')
  })
})
