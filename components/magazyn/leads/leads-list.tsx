'use client'

import Link from 'next/link'
import {
  Badge,
  EmptyState,
  FilterSelect,
  Pagination,
  SearchBox,
  SkeletonRows,
  SortTh,
  TD,
  TH,
  TableWrap,
  fmtDateTime,
  useListState,
  useRemoteList,
} from '@/components/magazyn/kit'
import { LEAD_FORMS, LEAD_FORM_LABEL, LEAD_STATUSES, LEAD_STATUS_LABEL, type LeadListItem, type LeadStatus } from '@/lib/leads/types'

const STATUS_TONE: Record<LeadStatus, 'info' | 'warn' | 'good' | 'bad'> = { new: 'info', in_progress: 'warn', closed: 'good', spam: 'bad' }

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{LEAD_STATUS_LABEL[status]}</Badge>
}

export function LeadsList() {
  const state = useListState()
  const { data, error, loading } = useRemoteList<LeadListItem>('/api/magazyn/leads', state)
  const filtered = ['q', 'status', 'form'].some((k) => state.get(k))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox state={state} placeholder="Szukaj: imię, e-mail, telefon, treść…" label="Szukaj leadów" />
        <FilterSelect
          state={state}
          name="status"
          label="Status"
          options={[{ value: 'open', label: 'Bez spamu' }, { value: 'all', label: 'Wszystkie statusy' }, ...LEAD_STATUSES.map((value) => ({ value, label: LEAD_STATUS_LABEL[value] }))]}
        />
        <FilterSelect
          state={state}
          name="form"
          label="Formularz"
          options={[{ value: 'all', label: 'Wszystkie formularze' }, ...LEAD_FORMS.map((value) => ({ value, label: LEAD_FORM_LABEL[value] }))]}
        />
      </div>
      {error ? <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <TableWrap caption="Leady">
        <thead>
          <tr>
            <SortTh state={state} field="createdAt" defaultSort="createdAt">Data</SortTh>
            <SortTh state={state} field="name" defaultSort="createdAt">Kto</SortTh>
            <th scope="col" className={TH}>Formularz</th>
            <th scope="col" className={TH}>Wiadomość</th>
            <th scope="col" className={TH}>Status</th>
          </tr>
        </thead>
        {loading && !data ? (
          <SkeletonRows cols={5} />
        ) : (
          <tbody className="divide-y divide-white/5">
            {data?.rows.map((lead) => (
              <tr key={lead.id} className="hover:bg-white/[0.03]">
                <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDateTime(lead.createdAt)}</td>
                <td className={TD}>
                  <Link href={`/magazyn/leady/${lead.id}`} className="font-medium text-white underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400">
                    {lead.name}
                  </Link>
                  <div className="text-xs text-neutral-400">{[lead.email, lead.phone].filter(Boolean).join(' · ')}</div>
                </td>
                <td className={TD}>
                  {LEAD_FORM_LABEL[lead.form]}
                  {lead.source ? <div className="text-xs text-neutral-400">{lead.source}</div> : null}
                </td>
                <td className={TD}>
                  <p className="line-clamp-2 max-w-md break-words text-neutral-300">{lead.message ?? '—'}</p>
                </td>
                <td className={TD}><LeadStatusBadge status={lead.status} /></td>
              </tr>
            ))}
          </tbody>
        )}
      </TableWrap>
      {data && data.rows.length === 0 ? (
        filtered ? (
          <EmptyState title="Brak wyników" hint="Zmień filtry albo wyszukiwaną frazę." />
        ) : (
          <EmptyState title="Brak leadów" hint="Nowe zgłoszenia z formularzy pojawią się tutaj automatycznie. Wcześniejsze są tylko w skrzynce e-mail." />
        )
      ) : null}
      {data ? <Pagination state={state} data={data} /> : null}
    </div>
  )
}
