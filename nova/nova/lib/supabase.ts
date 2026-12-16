import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

/** Acts as the signed-in user, so Row Level Security applies. */
export async function db(): Promise<any> {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list: any[]) => {
          try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
          catch { /* Server Components cannot set cookies; proxy.ts refreshes them. */ }
        },
      },
    },
  );
}

/** Bypasses security rules. Used only to grant ownership at sign-in. */
export function adminDb(): any {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
}

export async function session() {
  const supabase = await db();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: me } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  if (!me) redirect('/login');
  return { supabase, me };
}

export const when = (d: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(d));
