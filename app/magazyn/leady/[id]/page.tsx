import { LeadView } from '@/components/magazyn/leads/lead-view'
import { StudioFrame } from '@/components/magazyn/studio/page-frame'

export const dynamic = 'force-dynamic'

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <StudioFrame title="Szczegóły leada">
      <LeadView id={id} />
    </StudioFrame>
  )
}
