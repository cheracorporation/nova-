'use client';

import { createBrowserClient } from '@supabase/ssr';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

const browser = () => createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

export function GoogleButton() {
  return (
    <button onClick={() => browser().auth.signInWithOAuth({
      provider: 'google', options: { redirectTo: `${location.origin}/auth/callback` },
    })}>Continue with Google</button>
  );
}

/** Re-renders the page when a new message row is visible to this user. */
export function Live({ table, filter }: { table: string; filter?: string }) {
  const router = useRouter();
  useEffect(() => {
    const client = browser();
    const channel = client.channel(`${table}:${filter ?? 'mine'}`)
      .on('postgres_changes' as any, { event: 'INSERT', schema: 'public', table, filter }, () => router.refresh())
      .subscribe();
    return () => { client.removeChannel(channel); };
  }, [table, filter, router]);
  return null;
}

export function ErrorBanner() {
  const error = useSearchParams().get('error');
  return error ? <p role="alert" className="error">{error}</p> : null;
}
