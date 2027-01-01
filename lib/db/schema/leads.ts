import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import type { LeadField, LeadForm, LeadStatus } from '@/lib/leads/types'

/** Zgłoszenia z publicznych formularzy. Retencja 24 mies. od ostatniej zmiany (polityka prywatności §3). */
export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    form: text('form').$type<LeadForm>().notNull(),
    status: text('status').$type<LeadStatus>().notNull().default('new'),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    company: text('company'),
    message: text('message'),
    /** Skąd przyszło zgłoszenie (np. homepage, dla-agencji). */
    source: text('source'),
    /** Numer zlecenia (SYN-…) nadany wycenie. */
    reference: text('reference'),
    /** Pozostałe pola formularza, z etykietami, w kolejności z formularza. */
    fields: jsonb('fields').$type<LeadField[]>().notNull().default([]),
    /** Notatka właściciela. */
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('leads_created_idx').on(t.createdAt), index('leads_status_idx').on(t.status, t.createdAt)],
)
