import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { pingRedis } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const maxDuration = 30

/**
 * Codzienny ping Upstash (vercel.json → crons). Darmowa baza jest usuwana po ok. 30 dniach bez zapytań,
 * a bez niej logowanie do panelu jest odrzucane (fail-closed). Awaria = mail do właściciela.
 */
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    await pingRedis()
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[cron] Redis nie odpowiada', error)
    await alertOwner()
    return NextResponse.json({ error: 'REDIS_DOWN' }, { status: 503 })
  }
}

async function alertOwner(): Promise<void> {
  const key = process.env.RESEND_API_KEY
  const to = process.env.CONTACT_TO_EMAIL
  if (!key || !to) return
  try {
    const { error } = await new Resend(key).emails.send({
      from: 'Syntance <hello@syntance.com>',
      to: [to],
      subject: '[Alert] Redis nie działa — logowanie do magazynu zablokowane',
      text: 'Codzienny test bazy Upstash Redis nie powiódł się. Bez niej panel odrzuca logowanie.\n\nSprawdź: Vercel → Storage oraz https://syntance.com/api/health/deep',
    })
    if (error) console.error('[cron] alert Redis niewysłany', error)
  } catch (error) {
    console.error('[cron] alert Redis niewysłany', error)
  }
}
