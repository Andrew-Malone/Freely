import { redirect } from '@sveltejs/kit';

export const GET = async ({ url, locals: { supabase } }) => {
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') ?? '/inbox';

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Check if onboarding is complete
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: ctx } = await supabase
          .from('business_context')
          .select('onboarding_done')
          .eq('user_id', user.id)
          .single();

        if (!ctx?.onboarding_done) {
          throw redirect(303, '/onboarding');
        }
      }
      throw redirect(303, next);
    }
  }

  throw redirect(303, '/login?error=auth_failed');
};
