import { z } from 'zod'
import { LeadPatch, deleteLead, getLead, updateLead } from '@/lib/leads/store'
import { adminRoute } from '@/lib/studio/admin-api'
import { writeAudit } from '@/lib/studio/audit'
import { StudioHttpError } from '@/lib/studio/license-service'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }
const uuid = z.uuid()
const notFound = () => new StudioHttpError(404, 'UNKNOWN_LEAD')

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  return adminRoute(async () => {
    const lead = await getLead(uuid.parse(id))
    if (!lead) throw notFound()
    return lead
  })
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const body: unknown = await req.json().catch(() => null)
  return adminRoute(async (session) => {
    const leadId = uuid.parse(id)
    const patch = LeadPatch.parse(body)
    if (!(await updateLead(leadId, patch))) throw notFound()
    if (patch.status) await writeAudit({ actor: session.email, action: 'lead.status', target: leadId, meta: { status: patch.status } })
    return { ok: true }
  })
}

/** Trwałe usunięcie (spam, żądanie RODO). Audyt zapisuje tylko identyfikator. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  return adminRoute(async (session) => {
    const leadId = uuid.parse(id)
    if (!(await deleteLead(leadId))) throw notFound()
    await writeAudit({ actor: session.email, action: 'lead.delete', target: leadId })
    return { ok: true }
  })
}
