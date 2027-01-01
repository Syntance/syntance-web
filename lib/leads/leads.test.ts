import { describe, expect, it } from 'vitest'
import { LeadListParams, LeadPatch } from './store'
import { leadFields } from './types'

describe('leadFields', () => {
  it('pomija puste pola, zachowuje zero i „Nie”, listy rozbija na wiersze', () => {
    expect(leadFields([['A', ''], ['B', undefined], ['C', 0], ['D', false], ['E', ['x', 'y']], ['F', ' z ']])).toEqual([
      { label: 'C', value: '0' },
      { label: 'D', value: 'Nie' },
      { label: 'E', value: 'x\ny' },
      { label: 'F', value: 'z' },
    ])
  })
})

describe('walidacja API leadów', () => {
  it('domyślnie ukrywa spam i pokazuje najnowsze', () => {
    expect(LeadListParams.parse({})).toMatchObject({ status: 'open', form: 'all', sort: 'createdAt', dir: 'desc', page: 1 })
  })
  it('odrzuca pusty zapis i nieznany status', () => {
    expect(LeadPatch.safeParse({}).success).toBe(false)
    expect(LeadPatch.safeParse({ status: 'x' }).success).toBe(false)
    expect(LeadPatch.safeParse({ note: '' }).success).toBe(true)
  })
})
