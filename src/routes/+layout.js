import { createSupabaseBrowserClient } from '$lib/supabase';

export const load = async ({ data, depends }) => {
  depends('supabase:auth');
  const supabase = createSupabaseBrowserClient();
  return { supabase, user: data.user };
};
