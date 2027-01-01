import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, hasDb, schema } from '@/lib/db'
import { LEAD_FORMS, LEAD_STATUSES, type LeadDetail, type LeadField, type LeadForm, type LeadListItem, type LeadStatus } from './types'

const L = schema.leads
const SAVE_TIMEOUT_MS = 5_000

export interface NewLead {
  form: LeadForm
  /** Domyślnie `new`; formularz ustawia `spam`, gdy w treści jest link. */
  status?: LeadStatus
  name: string
  email: string
  phone?: string
  company?: string
  message?: string
  source?: string
  fields?: LeadField[]
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), SAVE_TIMEOUT_MS)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

/** Zapis zgłoszenia. Awaria bazy nie może zatrzymać maila do właściciela, więc błąd tylko logujemy (bez danych osobowych). */
export async function saveLead(lead: NewLead): Promise<string | null> {
  if (!hasDb()) return null
  try {
    const [row] = await withTimeout(
      getDb()
        .insert(L)
        .values({
          form: lead.form,
          status: lead.status ?? 'new',
          name: lead.name,
          email: lead.email,
          phone: lead.phone || null,
          company: lead.company || null,
          message: lead.message || null,
          source: lead.source || null,
          fields: lead.fields ?? [],
        })
        .returning({ id: L.id }),
    )
    return row?.id ?? null
  } catch (error) {
    console.error('[leads] zapis nieudany', lead.form, error instanceof Error ? error.name : 'unknown')
    return null
  }
}

/** Dopisuje numer zlecenia nadany po zapisie zgłoszenia. */
export async function setLeadReference(id: string | null, reference: string): Promise<void> {
  if (!id) return
  try {
    await withTimeout(getDb().update(L).set({ reference }).where(eq(L.id, id)).execute())
  } catch (error) {
    console.error('[leads] numer zlecenia niezapisany', error instanceof Error ? error.name : 'unknown')
  }
}

export const LeadListParams = z.object({
  q: z.string().max(100).default(''),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
  dir: z.enum(['asc', 'desc']).default('desc'),
  sort: z.enum(['createdAt', 'name']).default('createdAt'),
  /** `open` = wszystko poza spamem (widok domyślny). */
  status: z.enum(['open', 'all', ...LEAD_STATUSES]).default('open'),
  form: z.enum(['all', ...LEAD_FORMS]).default('all'),
})
export type LeadListParams = z.infer<typeof LeadListParams>

export const LeadPatch = z
  .object({ status: z.enum(LEAD_STATUSES).optional(), note: z.string().max(4000).optional() })
  .refine((v) => v.status !== undefined || v.note !== undefined)
export type LeadPatch = z.infer<typeof LeadPatch>

const escapeLike = (s: string): string => s.replace(/[\\%_]/g, '\\$&')

export async function listLeads(params: LeadListParams): Promise<{ rows: LeadListItem[]; total: number; page: number; pageSize: number }> {
  const db = getDb()
  const term = params.q.trim()
  const like = `%${escapeLike(term)}%`
  const digits = term.replace(/\D/g, '')
  const where = and(
    params.status === 'all' ? undefined : params.status === 'open' ? sql`${L.status} <> 'spam'` : eq(L.status, params.status),
    params.form === 'all' ? undefined : eq(L.form, params.form),
    term
      ? or(
          ilike(L.name, like),
          ilike(L.email, like),
          ilike(L.company, like),
          ilike(L.message, like),
          ilike(L.reference, like),
          digits.length >= 3 ? sql`regexp_replace(${L.phone}, '[^0-9]', '', 'g') like ${`%${digits}%`}` : undefined,
        )
      : undefined,
  )
  const column = params.sort === 'name' ? L.name : L.createdAt
  const [rows, counted] = await Promise.all([
    db
      .select({
        id: L.id,
        form: L.form,
        status: L.status,
        name: L.name,
        email: L.email,
        phone: L.phone,
        message: sql<string | null>`left(${L.message}, 160)`,
        source: L.source,
        createdAt: L.createdAt,
      })
      .from(L)
      .where(where)
      .orderBy(params.dir === 'asc' ? asc(column) : desc(column), desc(L.id))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize),
    db.select({ total: sql<number>`count(*)::int` }).from(L).where(where),
  ])
  return {
    rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    total: counted[0]?.total ?? 0,
    page: params.page,
    pageSize: params.pageSize,
  }
}

export async function getLead(id: string): Promise<LeadDetail | null> {
  const [row] = await getDb().select().from(L).where(eq(L.id, id)).limit(1)
  return row ? { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() } : null
}

export async function updateLead(id: string, patch: LeadPatch): Promise<boolean> {
  const rows = await getDb()
    .update(L)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(L.id, id))
    .returning({ id: L.id })
  return rows.length > 0
}

export async function deleteLead(id: string): Promise<boolean> {
  const rows = await getDb().delete(L).where(eq(L.id, id)).returning({ id: L.id })
  return rows.length > 0
}

export async function countNewLeads(): Promise<number> {
  const [row] = await getDb().select({ total: sql<number>`count(*)::int` }).from(L).where(eq(L.status, 'new'))
  return row?.total ?? 0
}
