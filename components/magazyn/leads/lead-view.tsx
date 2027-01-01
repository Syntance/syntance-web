'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useState } from 'react'
import { Mail, Phone, Trash2 } from 'lucide-react'
import { BTN, BTN_DANGER, BTN_PRIMARY, Breadcrumb, Card, CopyButton, api, errMsg, fmtDateTime, useConfirm, useNotify } from '@/components/magazyn/kit'
import { LeadStatusBadge } from '@/components/magazyn/leads/leads-list'
import { magazynInputClass, magazynTextareaClass } from '@/components/magazyn/ui'
import { LEAD_FORM_LABEL, LEAD_STATUSES, LEAD_STATUS_LABEL, type LeadDetail, type LeadStatus } from '@/lib/leads/types'

/** Wartości pochodzą od nadawcy: linki pokazujemy jako zwykły tekst, żeby nie klikać w spam. */
function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="text-sm text-neutral-400">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-sm text-neutral-100">{value}</dd>
    </div>
  )
}

export function LeadView({ id }: { id: string }) {
  const router = useRouter()
  const statusId = useId()
  const noteId = useId()
  const { notify, node } = useNotify()
  const { confirm, dialog } = useConfirm()
  const [lead, setLead] = useState<LeadDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api<LeadDetail>(`/api/magazyn/leads/${encodeURIComponent(id)}`)
      .then((d) => {
        if (cancelled) return
        setLead(d)
        setNote(d.note)
      })
      .catch((e: unknown) => !cancelled && setError(errMsg(e)))
    return () => {
      cancelled = true
    }
  }, [id])

  async function save(patch: { status?: LeadStatus; note?: string }, message: string) {
    setBusy(true)
    try {
      await api(`/api/magazyn/leads/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      setLead((prev) => (prev ? { ...prev, ...patch } : prev))
      notify(message)
    } catch (e) {
      notify(errMsg(e), true)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    const ok = await confirm({ title: 'Usunąć tego leada?', body: 'Dane zgłoszenia znikną z magazynu na stałe. Mail w skrzynce zostanie.', confirmLabel: 'Usuń', danger: true })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/api/magazyn/leads/${id}`, { method: 'DELETE' })
      router.push('/magazyn/leady')
    } catch (e) {
      notify(errMsg(e), true)
      setBusy(false)
    }
  }

  if (error) return <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>
  if (!lead) return <p role="status" className="text-sm text-neutral-400">Wczytuję…</p>

  return (
    <div className="space-y-5">
      <Breadcrumb items={[{ href: '/magazyn/leady', label: 'Leady' }, { label: lead.name }]} />
      {node}
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <Card title={lead.name} actions={<LeadStatusBadge status={lead.status} />}>
            <div className="mb-3 flex flex-wrap gap-2">
              <a href={`mailto:${encodeURIComponent(lead.email)}`} className={BTN}>
                <Mail className="h-3.5 w-3.5" aria-hidden /> Odpisz
              </a>
              {lead.phone ? (
                <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} className={BTN}>
                  <Phone className="h-3.5 w-3.5" aria-hidden /> Zadzwoń
                </a>
              ) : null}
              <CopyButton value={lead.email} label="Kopiuj e-mail" />
            </div>
            <dl className="divide-y divide-white/5">
              <Row label="E-mail" value={lead.email} />
              <Row label="Telefon" value={lead.phone} />
              <Row label="Firma" value={lead.company} />
              <Row label="Formularz" value={LEAD_FORM_LABEL[lead.form]} />
              <Row label="Źródło" value={lead.source} />
              <Row label="Numer zlecenia" value={lead.reference} />
              <Row label="Otrzymano" value={fmtDateTime(lead.createdAt)} />
              {lead.fields.map((f, i) => (
                <Row key={`${i}-${f.label}`} label={f.label} value={f.value} />
              ))}
            </dl>
          </Card>
          {lead.message ? (
            <Card title="Wiadomość">
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-100">{lead.message}</p>
            </Card>
          ) : null}
        </div>

        <Card title="Obsługa">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor={statusId} className="text-sm font-medium text-neutral-300">Status</label>
              <select
                id={statusId}
                className={magazynInputClass}
                value={lead.status}
                disabled={busy}
                onChange={(e) => {
                  const status = LEAD_STATUSES.find((s) => s === e.target.value)
                  if (status) void save({ status }, 'Status zapisany.')
                }}
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>{LEAD_STATUS_LABEL[s]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={noteId} className="text-sm font-medium text-neutral-300">Notatka</label>
              <textarea id={noteId} className={magazynTextareaClass} rows={5} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <button type="button" className={BTN_PRIMARY} disabled={busy || note === lead.note} onClick={() => void save({ note }, 'Notatka zapisana.')}>
                Zapisz notatkę
              </button>
              <button type="button" className={BTN_DANGER} disabled={busy} onClick={() => void remove()}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Usuń
              </button>
            </div>
          </div>
        </Card>
      </div>
      {dialog}
    </div>
  )
}
