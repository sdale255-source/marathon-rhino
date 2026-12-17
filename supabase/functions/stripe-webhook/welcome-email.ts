// Welcome email, sent once per person when their subscription starts
// (normally the start of the 30-day free trial). Sent through Resend from
// hello@marathonrhino.run.
//
// Secret: RESEND_API_KEY. Without it the email is skipped (and logged) —
// it never stops a subscription from being recorded.
//
// "Once per person": profiles.welcome_email_sent_at is claimed before sending,
// so Stripe re-sending the same event can't produce a second email. If the
// send fails, the claim is released so a later event can try again.

// deno-lint-ignore-file no-explicit-any
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2?target=denonext'

const FROM = 'Marathon Rhino <hello@marathonrhino.run>'
const APP_URL = 'https://marathonrhino.run/marathon_rhino.html'
const LOGO_URL = 'https://marathonrhino.run/icons/icon-192.png'
const ORANGE = '#E8720C'
const NAVY = '#042C53'

const PLANS: Record<string, { name: string; price: string; donate: string }> = {
  standard: { name: 'Standard', price: '$2.50', donate: '50%' },
  platinum: { name: 'Awesome', price: '$4.50', donate: '75%' },
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function longDate(secs: number) {
  return new Date(secs * 1000).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York',
  })
}

function buildEmail(firstName: string, tier: string, trialEndSecs: number | null, hasCard: boolean) {
  const plan = PLANS[tier] ?? PLANS.standard
  const hi = firstName ? `Hi ${firstName},` : 'Hi there,'
  const trialEnd = trialEndSecs ? longDate(trialEndSecs) : null

  // Three cases: trial with a card, trial with no card yet, paid straight away.
  const billingText = !trialEnd
    ? `Your ${plan.name} plan is ${plan.price} a month, charged to the card you entered.`
    : hasCard
      ? `Your free trial runs until ${trialEnd}. After that, your ${plan.name} plan is ${plan.price} a month, charged to the card you entered. If you cancel before ${trialEnd}, you won't be charged anything.`
      : `Your free trial runs until ${trialEnd}, and you haven't been asked for a card. To keep going after that, add a card in the app under Settings → Manage billing before ${trialEnd}; your ${plan.name} plan is then ${plan.price} a month. If you don't add one, your trial simply ends and you won't be charged anything.`
  // Same words for the HTML version, with the trial end date in bold.
  const billingLine = trialEnd
    ? esc(billingText).replace(trialEnd, `<strong>${trialEnd}</strong>`)
    : esc(billingText)

  const subject = trialEnd
    ? 'Welcome to Marathon Rhino — your free trial has started'
    : 'Welcome to Marathon Rhino'

  const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#f4f1ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d2a3a;">
  <tr><td style="background:${NAVY};padding:22px 24px;" align="center">
    <img src="${LOGO_URL}" width="64" height="64" alt="Marathon Rhino" style="display:block;border:0;border-radius:14px;">
    <div style="color:#ffffff;font-size:22px;font-weight:800;margin-top:10px;">Marathon Rhino</div>
    <div style="color:${ORANGE};font-size:13px;font-weight:600;margin-top:2px;">Train Awesome. Save Animals.</div>
  </td></tr>
  <tr><td style="padding:26px 24px 8px;font-size:15px;line-height:1.6;">
    <p style="margin:0 0 14px;">${esc(hi)}</p>
    <p style="margin:0 0 14px;">Welcome to Marathon Rhino! You're all set to log your runs, track your races and watch your miles add up on the maps.</p>
    <p style="margin:0 0 14px;">${billingLine}</p>
    <p style="margin:0 0 20px;">We donate ${plan.donate} of what we receive from your plan, split between Save the Rhino International and World Land Trust. Thank you for being part of it.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 22px;"><tr><td style="background:${ORANGE};border-radius:10px;">
      <a href="${APP_URL}" style="display:inline-block;padding:13px 26px;color:#ffffff;font-weight:700;font-size:16px;text-decoration:none;">Open Marathon Rhino</a>
    </td></tr></table>
    <p style="margin:0 0 14px;font-size:13px;color:#5a6a7e;">To add or update your card, change your plan or cancel at any time, open the app and go to <strong>Settings → Manage billing</strong>.</p>
    <p style="margin:0 0 6px;font-size:13px;color:#5a6a7e;">Questions? Just reply to this email.</p>
  </td></tr>
  <tr><td style="padding:16px 24px 22px;font-size:11px;color:#8a96a5;border-top:1px solid #eef0f3;" align="center">
    The Marathon Rhino Company LLC · <a href="https://marathonrhino.run" style="color:#8a96a5;">marathonrhino.run</a><br>
    You're receiving this because you started a Marathon Rhino subscription.
  </td></tr>
</table>
</td></tr></table>
</body></html>`

  const text = `${hi}

Welcome to Marathon Rhino! You're all set to log your runs, track your races and watch your miles add up on the maps.

${billingText}

We donate ${plan.donate} of what we receive from your plan, split between Save the Rhino International and World Land Trust. Thank you for being part of it.

Open Marathon Rhino: ${APP_URL}

To add or update your card, change your plan or cancel at any time, open the app and go to Settings → Manage billing.

Questions? Just reply to this email.

The Marathon Rhino Company LLC · marathonrhino.run`

  return { subject, html, text }
}

export async function sendWelcomeEmailOnce(
  admin: SupabaseClient,
  userId: string,
  tier: string | null,
  trialEndSecs: number | null,
  hasCard = true,
) {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) { console.warn('RESEND_API_KEY not set — welcome email skipped for', userId); return }

  // Claim it: only one event ever gets past this for a given person.
  const { data: claimed, error: claimErr } = await admin
    .from('profiles')
    .update({ welcome_email_sent_at: new Date().toISOString() })
    .eq('id', userId)
    .is('welcome_email_sent_at', null)
    .select('id, name')
  if (claimErr) { console.error('Welcome email claim failed', claimErr); return }
  if (!claimed || claimed.length === 0) return   // already sent (or no profile)

  const release = () => admin.from('profiles').update({ welcome_email_sent_at: null }).eq('id', userId)

  try {
    const { data: u, error: uErr } = await admin.auth.admin.getUserById(userId)
    const to = u?.user?.email
    if (uErr || !to) throw new Error('No email address for user ' + userId)

    const rawName = String((claimed[0] as any).name || '').trim()
    // Use a real-looking first name only (not the email-prefix default).
    const firstName = rawName && !rawName.includes('@') && rawName !== to.split('@')[0]
      ? rawName.split(/\s+/)[0] : ''

    const { subject, html, text } = buildEmail(firstName, tier || 'standard', trialEndSecs, hasCard)
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], reply_to: 'hello@marathonrhino.run', subject, html, text }),
    })
    if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`)
    console.log('Welcome email sent to user', userId)
  } catch (err) {
    console.error('Welcome email failed', err)
    await release()
  }
}

// For previewing the email without sending it.
export { buildEmail }
