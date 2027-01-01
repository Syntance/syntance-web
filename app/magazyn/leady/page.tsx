import { LeadsList } from '@/components/magazyn/leads/leads-list'
import { StudioFrame } from '@/components/magazyn/studio/page-frame'

export const dynamic = 'force-dynamic'

export default function LeadsPage() {
  return (
    <StudioFrame title="Leady" description="Zgłoszenia z formularzy: kontakt, audyt, wycena i rozmowa. Przechowywane 24 miesiące od ostatniej zmiany.">
      <LeadsList />
    </StudioFrame>
  )
}
