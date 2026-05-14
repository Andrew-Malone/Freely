import { json, error } from '@sveltejs/kit';
import OpenAI from 'openai';
import { OPENAI_API_KEY } from '$env/static/private';

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

const TONE_INSTRUCTIONS = {
  'professional-warm': 'Professional and helpful, but warm and human — like a trusted colleague who genuinely cares.',
  'casual':            'Conversational and friendly, like texting a knowledgeable friend. Relaxed, no stiffness.',
  'formal':            'Formal and precise. No contractions. Structured, clear, authoritative.',
  'concise':           'Extremely brief — 3 to 5 sentences maximum. One greeting, the answer, a sign-off. No filler.',
};

function buildSystemPrompt(ctx) {
  const tone = TONE_INSTRUCTIONS[ctx.tone] ?? TONE_INSTRUCTIONS['professional-warm'];

  const hoursText = (() => {
    const days = Object.entries(ctx.hours_days ?? {})
      .filter(([, on]) => on)
      .map(([d]) => d.charAt(0).toUpperCase() + d.slice(1))
      .join(', ');
    return days
      ? `${days}, ${ctx.hours_start ?? '9:00'} – ${ctx.hours_end ?? '17:00'} (${ctx.hours_timezone ?? 'local time'})`
      : 'Not specified';
  })();

  return `You are a customer email assistant for ${ctx.company_name || 'this business'}.

BUSINESS DESCRIPTION:
${ctx.description || 'Not provided.'}

TONE: ${tone}

BUSINESS HOURS: ${hoursText}

FAQ / POLICIES:
${ctx.faq || 'Not provided.'}

YOUR JOB:
Write a draft reply to the customer email the user provides.

RULES:
- Write in first person as the business owner
- Match the specified tone exactly — do not deviate
- Reference specific details from the customer's message to show you read it
- Keep it focused and human; no corporate filler
- End with a warm sign-off and leave "[Your Name]" as the signature placeholder
- Do NOT include a subject line
- Do NOT use markdown formatting (no bold, no bullet points) — plain prose only

RESPONSE FORMAT:
You must respond with valid JSON only. Two possible shapes:

If you have enough information to write a good reply:
{"status":"ready","draft":"<full reply text>"}

If critical business information is missing that prevents a useful reply:
{"status":"missing_info","missing_fields":["<specific question 1>","<specific question 2>"]}

Only return missing_info if you genuinely cannot write a useful reply without that info.
Respond with raw JSON and nothing else — no code fences, no commentary.`;
}

export const POST = async ({ request, locals }) => {
  const user = await locals.getUser();
  if (!user) throw error(401, 'Unauthorized');

  const { email_id } = await request.json();
  if (!email_id) throw error(400, 'email_id required');

  // Load email
  const { data: email, error: emailErr } = await locals.supabase
    .from('emails')
    .select('id, subject, from_name, from_email, body_text, snippet')
    .eq('id', email_id)
    .eq('user_id', user.id)
    .single();

  if (emailErr || !email) throw error(404, 'Email not found');

  // Load business context
  const { data: ctx } = await locals.supabase
    .from('business_context')
    .select('company_name, description, tone, faq, hours_timezone, hours_days, hours_start, hours_end')
    .eq('user_id', user.id)
    .single();

  const body = email.body_text?.trim() || email.snippet || '(no body)';

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.4,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: buildSystemPrompt(ctx ?? {}) },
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
    throw error(500, 'AI returned invalid JSON');
  }

  if (result.status === 'ready' && result.draft) {
    // Upsert draft (replace any previous generation)
    const { error: draftErr } = await locals.supabase
      .from('drafts')
      .upsert({
        email_id,
        user_id:        user.id,
        body:           result.draft,
        model:          'gpt-4o-mini',
        prompt_version: 'v1',
        generated_at:   new Date().toISOString(),
      }, { onConflict: 'email_id' });

    if (draftErr) throw error(500, draftErr.message);

    await locals.supabase
      .from('emails')
      .update({ draft_status: 'ready' })
      .eq('id', email_id);

    return json({ status: 'ready', draft: result.draft });
  }

  if (result.status === 'missing_info' && result.missing_fields?.length) {
    // Save missing fields to the draft row so we can display them
    await locals.supabase
      .from('drafts')
      .upsert({
        email_id,
        user_id:        user.id,
        body:           '',
        model:          'gpt-4o-mini',
        prompt_version: 'v1',
        missing_fields: result.missing_fields,
        generated_at:   new Date().toISOString(),
      }, { onConflict: 'email_id' });

    await locals.supabase
      .from('emails')
      .update({ draft_status: 'missing_info' })
      .eq('id', email_id);

    return json({ status: 'missing_info', missing_fields: result.missing_fields });
  }

  throw error(500, 'Unexpected AI response shape');
};
