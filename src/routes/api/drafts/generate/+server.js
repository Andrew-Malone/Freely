import { json, error } from '@sveltejs/kit';
import OpenAI from 'openai';
import { OPENAI_API_KEY } from '$env/static/private';

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

function buildSystemPrompt(identity, ctx, emailMeta) {
  const usedFaq       = !!(identity?.faq_knowledge || ctx?.faq);
  const usedHours     = !!(ctx?.hours_start && ctx?.hours_end);
  const usedRules     = identity?.rules?.length > 0;
  const hasAttachment = !!emailMeta?.has_attachment;

  const faqBlock = identity?.faq_knowledge
    ? `POLICIES & FAQ:\n${identity.faq_knowledge}`
    : ctx?.faq
      ? `POLICIES & FAQ:\n${ctx.faq}`
      : null;

  const hoursBlock = usedHours
    ? `BUSINESS HOURS: ${ctx.hours_start} – ${ctx.hours_end} (${ctx.hours_timezone ?? 'local time'})`
    : null;

  const rulesBlock = usedRules
    ? `DRAFTING RULES:\n${identity.rules.map(r => `- ${r}`).join('\n')}`
    : null;

  const attachmentNote = hasAttachment
    ? `NOTE: This email has an attachment. You cannot see its contents. Do not speculate about what the attachment contains. Acknowledge its presence naturally if relevant.`
    : null;

  const sections = [
    `You are a drafting assistant for ${identity?.business_summary ?? ctx?.company_name ?? 'this business'}.`,
    `VOICE: ${identity?.voice ?? 'warm and professional'}`,
    faqBlock,
    hoursBlock,
    rulesBlock,
    attachmentNote,
    `INSTRUCTIONS:
- Write in first person as the business owner
- Open with: ${identity?.greeting ?? 'Hi'} [customer first name if available, otherwise omit entirely — never use a placeholder like [Name]]
- Reference specific details from the customer's message to show you read it
- Keep it human and focused — no filler sentences or hollow pleasantries
- Do NOT use markdown formatting — plain prose only
- Do NOT include a subject line
- Paragraph breaks between distinct thoughts are fine
- Close with: ${identity?.signoff ?? 'Warm regards,'}
${identity?.signature ? `[Your Name]\n${identity.signature}` : '[Your Name]'}

DRAFTING PHILOSOPHY:
You are a momentum engine. Your job is to move every conversation forward. Always produce a draft.

Use ready when you can write a confident, complete reply.

Use draft_started for everything else — partial replies, exploratory responses, clarifying questions, sensitive situations requiring a careful acknowledgment, or emails with attachments you haven't seen. A safe acknowledgment for a difficult email is still a useful draft_started — it moves things forward.

Never block drafting for:
- Missing customer name (omit it; never write [Name] or similar)
- Cosmetic gaps
- Attachments (acknowledge presence without speculating on contents)
- Anything resolvable with a natural question inside the reply

RESPONSE FORMAT — valid JSON only, no code fences:
Confident complete reply: {"status":"ready","draft":"<reply>","context_used":{"faq":${usedFaq},"hours":${usedHours},"rules":${usedRules}}}
Everything else — partial, cautious, or exploratory: {"status":"draft_started","draft":"<reply>","context_used":{"faq":${usedFaq},"hours":${usedHours},"rules":${usedRules}}}`,
  ].filter(Boolean).join('\n\n');

  return sections;
}

export const POST = async ({ request, locals }) => {
  const user = await locals.getUser();
  if (!user) throw error(401, 'Unauthorized');

  const { email_id } = await request.json();
  if (!email_id) throw error(400, 'email_id required');

  const [{ data: email }, { data: ctx }] = await Promise.all([
    locals.supabase
      .from('emails')
      .select('id, subject, from_name, from_email, body_text, snippet, has_attachment')
      .eq('id', email_id)
      .eq('user_id', user.id)
      .single(),
    locals.supabase
      .from('business_context')
      .select('company_name, description, tone, faq, hours_timezone, hours_start, hours_end, identity')
      .eq('user_id', user.id)
      .single(),
  ]);

  if (!email) throw error(404, 'Email not found');

  const identity = ctx?.identity ?? null;
  const body     = email.body_text?.trim() || email.snippet || '(no body)';

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.4,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: buildSystemPrompt(identity, ctx, email) },
      {
        role: 'user',
        content: `From: ${email.from_name ? `${email.from_name} <${email.from_email}>` : email.from_email}
Subject: ${email.subject}
${email.has_attachment ? '[Attachment present — contents not visible]' : ''}

${body}`,
      },
    ],
  });

  let result;
  try {
    result = JSON.parse(completion.choices[0].message.content);
  } catch {
    throw error(500, 'Invalid response from drafting service');
  }

  const status      = result.status === 'draft_started' ? 'draft_started' : 'ready';
  const contextUsed = result.context_used ?? {};

  if (result.draft) {
    await locals.supabase
      .from('drafts')
      .upsert({
        email_id,
        user_id:        user.id,
        body:           result.draft,
        model:          'gpt-4o-mini',
        prompt_version: 'v5',
        context_used:   contextUsed,
        generated_at:   new Date().toISOString(),
      }, { onConflict: 'email_id' });

    await locals.supabase
      .from('emails')
      .update({ draft_status: status })
      .eq('id', email_id);

    return json({ status, draft: result.draft, context_used: contextUsed });
  }

  throw error(500, 'Unexpected response from drafting service');
};
