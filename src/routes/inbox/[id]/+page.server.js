import { error } from '@sveltejs/kit';

export const load = async ({ params, locals: { supabase } }) => {
  const { data: email, error: emailErr } = await supabase
    .from('emails')
    .select('id, subject, from_name, from_email, body_text, body_html, received_at, draft_status, gmail_thread_id')
    .eq('id', params.id)
    .single();

  if (emailErr || !email) throw error(404, 'Email not found');

  const { data: draft } = await supabase
    .from('drafts')
    .select('id, body, missing_fields, context_used, generated_at, edited_at')
    .eq('email_id', params.id)
    .maybeSingle();

  return { email, draft: draft ?? null };
};

export const actions = {
  skip: async ({ params, locals: { supabase } }) => {
    await supabase
      .from('emails')
      .update({ category: 'skipped' })
      .eq('id', params.id);
    return { success: true };
  },

  saveDraft: async ({ params, request, locals: { supabase, getUser } }) => {
    const user = await getUser();
    const form = await request.formData();
    const body = form.get('body');

    await supabase
      .from('drafts')
      .update({ body, edited_at: new Date().toISOString() })
      .eq('email_id', params.id)
      .eq('user_id', user.id);

    return { success: true };
  },
};
