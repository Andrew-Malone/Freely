import { json, error } from '@sveltejs/kit';
import { extractStyleSignals } from '$lib/style.js';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const MIN_CANDIDATE_SCORE = 15;

async function getGoogleToken(supabase) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.provider_token) throw error(401, 'No Google access token. Please sign in again.');
  return session.provider_token;
}

async function gmailFetch(path, token, params = {}) {
  const url = new URL(`${GMAIL_BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw error(res.status, `Gmail API error: ${await res.text()}`);
  return res.json();
}

function decode(payload, mime) {
  if (!payload) return '';
  if (payload.mimeType === mime && payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64url').toString('utf-8');
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      const result = decode(part, mime);
      if (result) return result;
    }
  }
  return '';
}

function headerVal(headers, name) {
  return headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function parseFrom(fromHeader) {
  const m = fromHeader.match(/^(.*?)\s*<(.+?)>$/);
  return m
    ? { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim() }
    : { name: '', email: fromHeader.trim() };
}

function hasAttachment(payload) {
  if (!payload) return false;
  if (payload.filename && payload.filename.length > 0) return true;
  return payload.parts?.some(hasAttachment) ?? false;
}

function isThreadBody(body) {
  return /on .{10,40} wrote:|from:.{5,60}@|-----original message/i.test(body);
}

// Determine whether an email is clearly automated/non-human and should be skipped.
// Keep this list narrow — inbox is for human conversations, even difficult ones.
function isAutoSkip(email) {
  const from    = (email.from_email ?? '').toLowerCase();
  const subject = (email.subject ?? '').toLowerCase();

  const automatedSenders = [
    'noreply@', 'no-reply@', 'donotreply@', 'mailer-daemon@', 'postmaster@',
    'bounce@', 'notifications@', 'updates@', 'alerts@', 'newsletter@',
    'marketing@', 'promo@', 'offers@', 'deals@', 'news@',
  ];
  if (automatedSenders.some(s => from.includes(s))) return true;

  if (/\bunsubscribe\b|\bnewsletter\b|automated reply|do not reply|out of office|auto-reply|auto reply/i.test(subject)) return true;

  // Receipts and order confirmations — clearly no reply needed
  if (/your order|order confirmed|order receipt|payment received|payment confirmation|your receipt|invoice #[0-9]/i.test(subject)) return true;

  return false;
}

// Score emails for "good first draft candidate" quality (used for onboarding best-pick only)
function scoreEmail(email) {
  const subject = (email.subject ?? '').toLowerCase();
  const body    = (email.body_text ?? '').toLowerCase();
  const from    = (email.from_email ?? '').toLowerCase();

  if (isAutoSkip(email)) return -999;
  if (isThreadBody(email.body_text ?? '')) return -30;

  let score = 0;

  // Body length sweet spot
  const len = (email.body_text ?? '').length;
  if (len > 60  && len < 500)  score += 30;
  if (len > 500 && len < 1200) score += 10;
  if (len > 3000)              score -= 20;
  if (len < 20)                score -= 15;

  // Questions = high intent
  const questions = (body.match(/\?/g) ?? []).length;
  score += Math.min(questions * 8, 24);

  // Customer-service signal words
  if (/order|return|refund|shipping|question|inquiry|purchase|help|issue|problem|delivery|exchange|tracking|status|cancel/i.test(subject)) score += 20;
  if (/order|return|refund|shipping|question|inquiry|purchase|help|issue|problem|delivery|exchange|tracking|status|cancel/i.test(body))    score += 8;

  // Recency
  if (email.received_at) {
    const ageHours = (Date.now() - new Date(email.received_at)) / 3_600_000;
    if (ageHours < 24) score += 15;
    if (ageHours < 72) score += 5;
  }

  // Unread
  if (!email.is_read) score += 10;

  return score;
}

export const POST = async ({ request, locals }) => {
  const user = await locals.getUser();
  if (!user) throw error(401, 'Unauthorized');

  const body = await request.json().catch(() => ({}));
  const isFirstSync = body.first_sync === true;

  const token = await getGoogleToken(locals.supabase);

  // ── 1. Fetch inbox messages ───────────────────────────
  const listData = await gmailFetch('/messages', token, {
    q: 'in:inbox -category:promotions -category:social -category:updates',
    maxResults: '50',
  });

  const messageRefs = listData.messages ?? [];

  let styleSignals = null;

  // ── 2. On first sync: also fetch sent emails for style ─
  if (isFirstSync) {
    try {
      const sentList = await gmailFetch('/messages', token, {
        q: 'in:sent',
        maxResults: '15',
      });
      const sentRefs = sentList.messages ?? [];
      if (sentRefs.length >= 2) {
        const sentMessages = await Promise.all(
          sentRefs.map(ref => gmailFetch(`/messages/${ref.id}`, token, { format: 'full' }))
        );
        const sentBodies = sentMessages
          .map(msg => decode(msg.payload, 'text/plain'))
          .filter(Boolean);
        styleSignals = extractStyleSignals(sentBodies);
      }
    } catch {
      // Style extraction is best-effort — don't fail the sync
    }
  }

  if (messageRefs.length === 0) {
    return json({ synced: 0, total: 0, best_email_id: null, fallback_reason: 'empty_inbox', style_signals: styleSignals });
  }

  // ── 3. Fetch full inbox messages in batches ───────────
  const allMessages = [];
  for (let i = 0; i < messageRefs.length; i += 10) {
    const batch = messageRefs.slice(i, i + 10);
    const fetched = await Promise.all(
      batch.map(ref => gmailFetch(`/messages/${ref.id}`, token, { format: 'full' }))
    );
    allMessages.push(...fetched);
  }

  const rows = allMessages.map(msg => {
    const headers        = msg.payload?.headers ?? [];
    const { name, email } = parseFrom(headerVal(headers, 'From'));
    const attachment     = hasAttachment(msg.payload);
    const row = {
      user_id:          user.id,
      gmail_message_id: msg.id,
      gmail_thread_id:  msg.threadId,
      subject:          headerVal(headers, 'Subject') || '(no subject)',
      from_name:        name,
      from_email:       email,
      snippet:          msg.snippet ?? '',
      body_text:        decode(msg.payload, 'text/plain'),
      body_html:        decode(msg.payload, 'text/html'),
      received_at:      new Date(parseInt(msg.internalDate)).toISOString(),
      has_attachment:   attachment,
      is_read:          !msg.labelIds?.includes('UNREAD'),
    };
    // Auto-categorize: only clearly automated/non-human emails go to skipped
    const skip = isAutoSkip(row);
    row.category     = skip ? 'skipped' : 'inbox';
    row.draft_status = skip ? 'skipped'  : 'pending';
    return row;
  });

  const { data: inserted, error: dbErr } = await locals.supabase
    .from('emails')
    .upsert(rows, { onConflict: 'user_id,gmail_message_id', ignoreDuplicates: true })
    .select('id');

  if (dbErr) throw error(500, dbErr.message);

  await locals.supabase.from('sync_log').insert({
    user_id:     user.id,
    event:       isFirstSync ? 'initial_sync' : 'manual_sync',
    emails_seen: messageRefs.length,
    emails_new:  inserted?.length ?? 0,
  });

  // ── 4. Score candidates for first draft ───────────────
  let bestEmailId   = null;
  let fallbackReason = null;

  if (isFirstSync) {
    const { data: candidates } = await locals.supabase
      .from('emails')
      .select('id, subject, from_email, body_text, is_read, received_at')
      .eq('user_id', user.id)
      .eq('category', 'inbox')
      .eq('draft_status', 'pending')
      .order('received_at', { ascending: false })
      .limit(50);

    if (candidates?.length) {
      const scored = candidates
        .map(e => ({ ...e, score: scoreEmail(e) }))
        .sort((a, b) => b.score - a.score);

      const best = scored[0];
      if (best.score >= MIN_CANDIDATE_SCORE) {
        bestEmailId = best.id;
      } else {
        fallbackReason = 'no_strong_candidate';
      }
    } else {
      fallbackReason = 'no_candidates';
    }
  }

  return json({
    synced:         inserted?.length ?? 0,
    total:          messageRefs.length,
    best_email_id:  bestEmailId,
    fallback_reason: fallbackReason,
    style_signals:  styleSignals,
  });
};
