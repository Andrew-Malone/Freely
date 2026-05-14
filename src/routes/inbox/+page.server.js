export const load = async ({ locals: { supabase } }) => {
  const { data: emails } = await supabase
    .from('emails')
    .select('id, from_name, from_email, subject, snippet, received_at, category, draft_status, is_read')
    .order('received_at', { ascending: false });

  return { emails: emails ?? [] };
};
