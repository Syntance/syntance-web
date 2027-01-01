import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn() }))

import { formSubmissionAllowed, hasMessageLink, personNameSchema } from './forms-anti-spam'
import { rateLimit } from '@/lib/rate-limit'

describe('personNameSchema', () => {
  it.each([
    'https://share.google/rCG68vKs9m1TwTERM',
    'share.google/rCG68vKs9m1TwTERM',
    'www.example.test',
    'Wygrana bit.ly/abc',
    'Jan kup-teraz.com',
    'Jan\r\nATTENDEE:x',
  ])('odrzuca %j', (name) => {
    expect(personNameSchema.safeParse(name).success).toBe(false)
  })

  it.each(['Jan Kowalski', 'J.Kowalski', 'Jan.Kowalski', "Anna O'Neil-Żółć", 'ABC Sp. z o.o.', 'dr inż. Ewa Nowak'])('przepuszcza %j', (name) => {
    expect(personNameSchema.safeParse(name).success).toBe(true)
  })
})

describe('hasMessageLink', () => {
  it.each(['-> https://share.google/abc < gift', 'Zobacz www.example.test', 'kup na bit.ly/abc', 'HTTP://X.TEST'])('wykrywa link w %j', (text) => {
    expect(hasMessageLink(text)).toBe(true)
  })

  it.each([undefined, '', 'Mam stronę firma.pl i sklep.', 'Proszę o kontakt: jan@firma.pl', 'Node.js/React, 24/7, ok. 5 tys./mies.'])('przepuszcza %j', (text) => {
    expect(hasMessageLink(text)).toBe(false)
  })
})

describe('formSubmissionAllowed', () => {
  const input = { form: 'contact', ip: '203.0.113.7', email: 'Jan@Example.test' }
  beforeEach(() => {
    vi.mocked(rateLimit).mockReset()
  })

  it('blokuje, gdy wyczerpany jest limit adresu, mimo świeżego IP', async () => {
    vi.mocked(rateLimit).mockImplementation(({ key }) => Promise.resolve({ ok: !key.includes(':email:'), retryAfter: 60 }))
    expect(await formSubmissionAllowed(input)).toBe(false)
  })

  it('nie zapisuje adresu e-mail ani IP jawnie w kluczu', async () => {
    vi.mocked(rateLimit).mockResolvedValue({ ok: true, retryAfter: 0 })
    expect(await formSubmissionAllowed(input)).toBe(true)
    for (const [opts] of vi.mocked(rateLimit).mock.calls) {
      expect(opts.key).not.toMatch(/example|203\.0/i)
      expect(opts.failOpen).toBe(true)
    }
  })
})
