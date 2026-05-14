import { json, error } from '@sveltejs/kit';
import { createServerClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

// Fetch a fresh access token from Supabase session (Google token is in provider_token)
async function getGoogleToken(supabase) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.provider_token) throw error(401, 'No Google access token. Please re-authenticate.');
  return session.provider_token;
}

async function gmailFetch(path, token, params = {}) {
  const url = new URL(`${GMAIL_BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const text = await res.text();
    throw error(res.status, `Gmail API error: ${text}`);
  }
  return res.json();
}

function decodeBody(payload) {
  // Walk MIME parts to find text/plain
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64url').toString('utf-8');
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      const text = decodeBody(part);
      if (text) return text;
    }
  }
  return '';
}

function decodeHtml(payload) {
  if (!payload) return '';
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64url').toString('utf-8');
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      const html = decodeHtml(part);
      if (html) return html;
    }
  }
  return '';
}

function headerVal(headers, name) {
  return headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function parseFrom(fromHeader) {
  // "Emma Chen <emma@example.com>" or "emma@example.com"
  const match = fromHeader.match(/^(.*?)\s*<(.+?)>$/);
  if (match) return { name: match[1].trim().replace(/^"|"$/g, ''), email: match[2].trim() };
  return { name: '', email: fromHeader.trim() };
}

export const POST = async ({ request, locals }) => {
  const user = await locals.getUser();
  if (!user) throw error(401, 'Unauthorized');

  const token = await getGoogleToken(locals.supabase);

  // List inbox messages (exclude promotions/social/updates)
  const listData = await gmailFetch('/messages', token, {
    q: 'in:inbox -category:promotions -category:social -category:updates',
    maxResults: '50',
  });

  const messageRefs = listData.messages ?? [];
  if (messageRefs.length === 0) {
    return json({ synced: 0, message: 'Inbox is empty.' });
  }

  // Fetch full messages in parallel (batches of 10 to avoid rate limits)
  const batchSize = 10;
  const allMessages = [];
  for (let i = 0; i < messageRefs.length; i += batchSize) {
    const batch = messageRefs.slice(i, i + batchSize);
    const fetched = await Promise.all(
      batch.map(ref => gmailFetch(`/messages/${ref.id}`, token, { format: 'full' }))
    );
    allMessages.push(...fetched);
  }

  // Map to our schema
  const rows = allMessages.map(msg => {
    const headers = msg.payload?.headers ?? [];
    const { name, email } = parseFrom(headerVal(headers, 'From'));
    return {
      user_id:          user.id,
      gmail_message_id: msg.id,
      gmail_thread_id:  msg.threadId,
      subject:          headerVal(headers, 'Subject') || '(no subject)',
      from_name:        name,
      from_email:       email,
      snippet:          msg.snippet ?? '',
      body_text:        decodeBody(msg.payload),
      body_html:        decodeHtml(msg.payload),
      received_at:      new Date(parseInt(msg.internalDate)).toISOString(),
      category:         'inbox',
      draft_status:     'pending',
      is_read:          !msg.labelIds?.includes('UNREAD'),
    };
  });

  // Upsert — skip messages we already have
  const { data: inserted, error: dbErr } = await locals.supabase
    .from('emails')
    .upsert(rows, { onConflict: 'user_id,gmail_message_id', ignoreDuplicates: true })
    .select('id');

  if (dbErr) throw error(500, dbErr.message);

  const newCount = inserted?.length ?? 0;

  // Log the sync
  await locals.supabase.from('sync_log').insert({
    user_id:     user.id,
    event:       'manual_sync',
    emails_seen: messageRefs.length,
    emails_new:  newCount,
  });

  return json({ synced: newCount, total: messageRefs.length });
};
