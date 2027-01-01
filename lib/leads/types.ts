/** Typy i etykiety leadów — wspólne dla serwera i panelu (bez importów Node/DB). */
export const LEAD_FORMS = ['contact', 'audit', 'quote', 'meeting'] as const
export type LeadForm = (typeof LEAD_FORMS)[number]
export const LEAD_FORM_LABEL: Record<LeadForm, string> = {
  contact: 'Kontakt',
  audit: 'Audyt strony',
  quote: 'Wycena',
  meeting: 'Rozmowa',
}

export const LEAD_STATUSES = ['new', 'in_progress', 'closed', 'spam'] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'Nowy',
  in_progress: 'W kontakcie',
  closed: 'Zamknięty',
  spam: 'Spam',
}

export interface LeadField {
  label: string
  value: string
}

export interface LeadListItem {
  id: string
  form: LeadForm
  status: LeadStatus
  name: string
  email: string
  phone: string | null
  message: string | null
  source: string | null
  createdAt: string
}

export interface LeadDetail extends LeadListItem {
  company: string | null
  reference: string | null
  fields: LeadField[]
  note: string
  updatedAt: string
}

type FieldValue = string | number | boolean | string[] | null | undefined

/** Pary etykieta–wartość gotowe do zapisu; puste pomija, tak/nie i listy zamienia na tekst. */
export function leadFields(entries: [label: string, value: FieldValue][]): LeadField[] {
  return entries.flatMap(([label, value]) => {
    if (value === null || value === undefined) return []
    const text = typeof value === 'boolean' ? (value ? 'Tak' : 'Nie') : Array.isArray(value) ? value.join('\n') : String(value).trim()
    return text ? [{ label, value: text }] : []
  })
}
