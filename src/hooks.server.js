import { createServerClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$env/static/public';
import { redirect } from '@sveltejs/kit';

const PUBLIC_ROUTES = ['/login', '/auth/callback'];

export const handle = async ({ event, resolve }) => {
  event.locals.supabase = createServerClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => event.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) => {
          event.cookies.set(name, value, { ...options, path: '/' });
        });
      },
    },
  });

  // Use getUser() for secure server-side auth checks (not getSession which uses unverified JWT)
  event.locals.getUser = async () => {
    const { data: { user }, error } = await event.locals.supabase.auth.getUser();
    return error ? null : user;
  };

  // Protect all routes except public ones
  const pathname = event.url.pathname;
  const isPublic = PUBLIC_ROUTES.some(r => pathname.startsWith(r)) || pathname === '/';

  if (!isPublic) {
    const user = await event.locals.getUser();
    if (!user) throw redirect(303, '/login');
  }

  return resolve(event, {
    filterSerializedResponseHeaders: (name) => name === 'content-range' || name === 'x-supabase-api-version',
  });
};
