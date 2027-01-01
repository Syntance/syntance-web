import { LeadListParams, listLeads } from '@/lib/leads/store'
import { adminRoute } from '@/lib/studio/admin-api'

export const runtime = 'nodejs'

export function GET(req: Request) {
  const params = Object.fromEntries(new URL(req.url).searchParams)
  return adminRoute(async () => listLeads(LeadListParams.parse(params)))
}
