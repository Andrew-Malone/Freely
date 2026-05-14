

export const actions = {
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
