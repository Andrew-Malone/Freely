import { json, error } from '@sveltejs/kit';
import OpenAI from 'openai';
import { OPENAI_API_KEY } from '$env/static/private';
import { renderStyleSummary } from '$lib/style.js';

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

const TONE_MAP = {
  'professional-warm': 'warm, professional, and genuinely helpful',
  'casual':            'casual, friendly, and conversational',
  'formal':            'formal, precise, no contractions',
  'concise':           'extremely brief — 3 to 5 sentences max',
};

export const POST = async ({ request, locals }) => {
  const user = await locals.getUser();
  if (!user) throw error(401, 'Unauthorized');

  const body = await request.json().catch(() => ({}));
  const styleSignals = body.style_signals ?? null;

  const { data: ctx, error: ctxErr } = await locals.supabase
    .from('business_context')
    .select('company_name, description, tone, faq, hours_timezone, hours_days, hours_start, hours_end')
    .eq('user_id', user.id)
    .single();

  if (ctxErr || !ctx) throw error(404, 'Business context not found');

  const hoursText = (() => {
    const days = Object.entries(ctx.hours_days ?? {})
      .filter(([, on]) => on)
      .map(([d]) => d.charAt(0).toUpperCase() + d.slice(1))
      .join(', ');
    return days
      ? `${days}, ${ctx.hours_start} – ${ctx.hours_end} (${ctx.hours_timezone})`
      : 'Not specified';
  })();

  const styleDescription = renderStyleSummary(styleSignals);

  const userContent = [
    `Business name: ${ctx.company_name || 'Not provided'}`,
    `Description: ${ctx.description || 'Not provided'}`,
    `Tone preference: ${TONE_MAP[ctx.tone] ?? ctx.tone}`,
    `Business hours: ${hoursText}`,
    `FAQ / Policies: ${ctx.faq || 'Not provided'}`,
    styleDescription ? `Observed writing style from sent emails: ${styleDescription}` : null,
    styleSignals?.signoff ? `Actual signoff used: "${styleSignals.signoff}"` : null,
    styleSignals?.signature_block ? `Actual signature block: "${styleSignals.signature_block}"` : null,
    styleSignals?.greeting ? `Typical greeting: "${styleSignals.greeting}"` : null,
  ].filter(Boolean).join('\n');

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `You compress business onboarding information and observed writing style into a structured identity object used for email drafting. Prioritize the observed writing style data over the stated tone preference — what someone actually writes is more reliable than what they say.

Return only valid JSON matching this exact shape:
{
  "voice": "10-word-max phrase describing communication style, derived from actual style if available",
  "business_summary": "1–2 sentences describing what the business does and who they serve",
  "faq_knowledge": "key policies and facts as a single compact paragraph, or null if none provided",
  "rules": ["2–5 concrete drafting rules derived from context and observed style"],
  "greeting": "typical greeting to open with, e.g. 'Hi' or 'Hello'",
  "signoff": "exact sign-off line to use, e.g. 'Warm regards,' — use observed signoff if available",
  "signature": "signature block if detected, or null"
}`,
      },
      { role: 'user', content: userContent },
    ],
  });

  let identity;
  try {
    identity = JSON.parse(completion.choices[0].message.content);
  } catch {
    throw error(500, 'Failed to parse identity response');
  }

  // Attach raw style signals for future reference
  if (styleSignals) {
    identity._style_signals = {
      avg_words:        styleSignals.avg_words,
      verbosity:        styleSignals.verbosity,
      warmth:           styleSignals.warmth,
      sample_count:     styleSignals.sample_count,
      exclamation_rate: styleSignals.exclamation_rate,
    };
  }

  const { error: saveErr } = await locals.supabase
    .from('business_context')
    .update({ identity })
    .eq('user_id', user.id);

  if (saveErr) throw error(500, saveErr.message);

  return json({ identity });
};
