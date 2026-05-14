import { json, error } from '@sveltejs/kit';
import OpenAI from 'openai';
import { OPENAI_API_KEY } from '$env/static/private';

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

function buildSystemPrompt(identity, ctx) {
  const usedFaq    = !!(identity?.faq_knowledge || ctx?.faq);
  const usedHours  = !!(ctx?.hours_start && ctx?.hours_end);
  const usedRules  = identity?.rules?.length > 0;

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

  const sections = [
    `You are a drafting assistant for ${identity?.business_summary ?? ctx?.company_name ?? 'this business'}.`,
    `VOICE: ${identity?.voice ?? 'warm and professional'}`,
    faqBlock,
    hoursBlock,
    rulesBlock,
    `INSTRUCTIONS:
- Write in first person as the business owner
- Open with: ${identity?.greeting ?? 'Hi'} [customer first name if available, otherwise nothing]
- Reference specific details from the customer's message to show you read it
- Keep it human and focused — no filler sentences or hollow pleasantries
- Do NOT use markdown formatting — plain prose only
- Do NOT include a subject line
- Paragraph breaks between distinct thoughts are fine
- Close with: ${identity?.signoff ?? 'Warm regards,'}
${identity?.signature ? `[Your Name]\n${identity.signature}` : '[Your Name]'}

RESPONSE FORMAT — valid JSON only, no code fences:
If you can write a good reply: {"status":"ready","draft":"<reply text>","context_used":{"faq":${usedFaq},"hours":${usedHours},"rules":${usedRules}}}
If critical info is missing: {"status":"missing_info","missing_fields":["<question 1>","<question 2>"],"context_used":{"faq":${usedFaq},"hours":${usedHours},"rules":${usedRules}}}`,
  ].filter(Boolean).join('\n\n');

  return sections;
}

export const POST = async ({ request, locals }) => {
  const user = await locals.getUser();
  if (!user) throw error(401, 'Unauthorized');

  const { email_id } = await request.json();
  if (!email_id) throw error(400, 'email_id required');

  // Load email + business context in parallel
  const [{ data: email }, { data: ctx }] = await Promise.all([
    locals.supabase
      .from('emails')
      .select('id, subject, from_name, from_email, body_text, snippet')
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
  const body = email.body_text?.trim() || email.snippet || '(no body)';

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.4,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: buildSystemPrompt(identity, ctx) },
      {
        role: 'user',
        content: `From: ${email.from_name ? `${email.from_name} <${email.from_email}>` : email.from_email}
Subject: ${email.subject}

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

  const contextUsed = result.context_used ?? {};

  if (result.status === 'ready' && result.draft) {
    await locals.supabase
      .from('drafts')
      .upsert({
        email_id,
        user_id:        user.id,
        body:           result.draft,
        model:          'gpt-4o-mini',
        prompt_version: 'v2',
        context_used:   contextUsed,
        generated_at:   new Date().toISOString(),
      }, { onConflict: 'email_id' });

    await locals.supabase
      .from('emails')
      .update({ draft_status: 'ready' })
      .eq('id', email_id);

    return json({ status: 'ready', draft: result.draft, context_used: contextUsed });
  }

  if (result.status === 'missing_info') {
    await locals.supabase
      .from('drafts')
      .upsert({
        email_id,
        user_id:        user.id,
        body:           '',
        model:          'gpt-4o-mini',
        prompt_version: 'v2',
        missing_fields: result.missing_fields ?? [],
        context_used:   contextUsed,
        generated_at:   new Date().toISOString(),
      }, { onConflict: 'email_id' });

    await locals.supabase
      .from('emails')
      .update({ draft_status: 'missing_info' })
      .eq('id', email_id);

    return json({ status: 'missing_info', missing_fields: result.missing_fields, context_used: contextUsed });
  }

  throw error(500, 'Unexpected response from drafting service');
};
