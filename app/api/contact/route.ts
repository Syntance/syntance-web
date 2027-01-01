import { NextResponse } from "next/server";
import { z } from "zod";
import { Resend } from "resend";
import { getEmailTemplates } from "@/lib/db/queries/settings";
import {
  renderContactFormClientEmail,
  renderContactFormOwnerPlain,
} from "@/lib/emails/templates";
import { formSubmissionAllowed, hasMessageLink, LIMIT_ERROR, NAME_ERROR, personNameSchema } from "@/lib/forms-anti-spam";
import { saveLead } from "@/lib/leads/store";
import { leadFields } from "@/lib/leads/types";

const schema = z.object({
  name: personNameSchema,
  email: z.string().email(),
  phone: z.string().min(9).max(20).transform(val => val.replace(/\D/g, '')).refine(val => val.length >= 9, {
    message: "Numer telefonu musi mieć minimum 9 cyfr"
  }),
  message: z.string().min(10).max(2000),
  hp: z.string().optional().default(""),
  source: z.string().optional().default("website"),
  /** Kwalifikacja leada z formularza partnerskiego (/dla-agencji). Opcjonalna — inne formularze jej nie wysyłają. */
  partner: z
    .object({
      entityType: z.string().max(60).optional().default(""),
      preferredMode: z.string().max(60).optional().default(""),
      yearlyVolume: z.string().max(60).optional().default(""),
    })
    .optional(),
});

/** Blok "Dane partnerskie" doklejany do maila właściciela (szablon w CMS nie zna tych tokenów). */
function renderPartnerBlock(partner: {
  entityType: string;
  preferredMode: string;
  yearlyVolume: string;
}): string {
  const rows = [
    ["Typ podmiotu", partner.entityType],
    ["Preferowany tryb", partner.preferredMode],
    ["Wolumen roczny", partner.yearlyVolume],
  ].filter(([, value]) => value.length > 0);

  if (rows.length === 0) return "";
  return `\n\n--- Dane partnerskie ---\n${rows.map(([label, value]) => `${label}: ${value}`).join("\n")}`;
}

// Lazy initialization to avoid build-time errors
let resend: Resend | null = null;
function getResend() {
  if (!resend) {
    resend = new Resend(process.env.RESEND_API_KEY || "");
  }
  return resend;
}

// very simple rate-limit (memory)
const hits = new Map<string, number>();
function limited(ip: string) {
  const now = Date.now();
  const last = hits.get(ip) ?? 0;
  if (now - last < 30_000) return true;
  hits.set(ip, now);
  return false;
}

export async function POST(req: Request) {
  try {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "0.0.0.0";
    if (limited(ip)) return NextResponse.json({ ok: false, error: "Too many requests" }, { status: 429 });

    const json = await req.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success || (parsed.data.hp && parsed.data.hp.length > 0)) {
      const badName = parsed.error?.issues.some((issue) => issue.message === NAME_ERROR);
      return NextResponse.json(badName ? { ok: false, error: NAME_ERROR } : { ok: false }, { status: 400 });
    }
    if (!(await formSubmissionAllowed({ form: "contact", ip, email: parsed.data.email }))) {
      return NextResponse.json({ ok: false, error: LIMIT_ERROR }, { status: 429 });
    }

    const { name, email, phone, message, source, partner } = parsed.data;
    const resendClient = getResend();
    const formattedPhone = phone.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');

    // Zapis przed mailami: awaria poczty nie może zgubić leada.
    const suspicious = hasMessageLink(message);
    const leadId = await saveLead({
      form: "contact",
      status: suspicious ? "spam" : "new",
      name,
      email,
      phone: formattedPhone,
      message,
      source,
      fields: leadFields([
        ["Typ podmiotu", partner?.entityType],
        ["Preferowany tryb", partner?.preferredMode],
        ["Wolumen roczny", partner?.yearlyVolume],
      ]),
    });

    // Oznaczone jako spam: lead czeka w magazynie, bez maili. Gdy zapis się nie udał, wysyłamy normalnie, żeby nic nie zginęło.
    if (suspicious && leadId) return NextResponse.json({ ok: true });

    const emailTemplates = await getEmailTemplates();
    const firstName = name.split(' ')[0] ?? name;
    const ownerContent = renderContactFormOwnerPlain(
      {
        name,
        email,
        phone: formattedPhone,
        message,
        source,
      },
      emailTemplates,
    );
    const clientContent = renderContactFormClientEmail({ firstName }, emailTemplates);

    // 1. Email do zespołu Syntance
    await resendClient.emails.send({
      from: "Syntance <hello@syntance.com>",
      to: [process.env.CONTACT_TO_EMAIL!],
      replyTo: email,
      subject: ownerContent.subject,
      text: partner ? `${ownerContent.text}${renderPartnerBlock(partner)}` : ownerContent.text,
    });

    // 2. Email potwierdzający do klienta
    await resendClient.emails.send({
      from: "Syntance <hello@syntance.com>",
      to: [email],
      subject: clientContent.subject,
      html: clientContent.html,
      text: clientContent.text,
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

