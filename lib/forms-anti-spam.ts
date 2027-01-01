import { createHash } from 'node:crypto'
import { z } from 'zod'
import { rateLimit } from '@/lib/rate-limit'

/**
 * Publiczne formularze wysyłają potwierdzenie na adres wpisany przez nadawcę, a imię trafia do powitania.
 * Link w polu „imię” zamienia więc formularz w przekaźnik spamu z naszej domeny — dlatego go odrzucamy.
 * Kropka w nazwisku („J.Kowalski”) jest dozwolona; blokujemy schemat, www., domenę ze ścieżką i popularne TLD.
 */
const LINK_PATTERN =
  /:\/\/|\bwww\.|[a-z0-9-]\.[a-z]{2,}\/|[a-z0-9-]\.(?:com|pl|net|org|io|ru|info|biz|xyz|top|site|online|shop|link|google|me|ly|gl)\b/i

export const NAME_ERROR = 'Podaj imię i nazwisko bez linków.'

export function isSafeName(value: string): boolean {
  return !LINK_PATTERN.test(value) && !/[\r\n<>]/.test(value)
}

export const personNameSchema = z.string().trim().min(2).max(120).refine(isSafeName, { message: NAME_ERROR })

/**
 * Link w treści wiadomości: schemat, www. albo znana domena ze ścieżką.
 * Sama nazwa domeny („mam stronę firma.pl”) i adres e-mail to zwykła treść od klienta, więc ich nie liczymy.
 */
const MESSAGE_LINK_PATTERN =
  /:\/\/|\bwww\.|[a-z0-9-]\.(?:com|pl|net|org|io|ru|info|biz|xyz|top|site|online|shop|link|google|me|ly|gl)\/\S/i

export function hasMessageLink(value: string | undefined): boolean {
  return value !== undefined && MESSAGE_LINK_PATTERN.test(value)
}

export const LIMIT_ERROR = 'Za dużo zgłoszeń. Napisz na kontakt@syntance.com.'

const hash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32)

/**
 * Wspólny dla instancji limit zgłoszeń: na IP i na adres odbiorcy (chroni obce skrzynki przy rotacji IP).
 * failOpen: awaria Redisa nie może odcinać prawdziwych leadów — wtedy zostaje limit w pamięci procesu.
 */
export async function formSubmissionAllowed(opts: { form: string; ip: string; email: string }): Promise<boolean> {
  const [byIp, byEmail] = await Promise.all([
    rateLimit({ key: `form:${opts.form}:ip:${hash(opts.ip)}`, limit: 5, windowSec: 3600, failOpen: true }),
    rateLimit({ key: `form:${opts.form}:email:${hash(opts.email.trim().toLowerCase())}`, limit: 3, windowSec: 86_400, failOpen: true }),
  ])
  return byIp.ok && byEmail.ok
}
