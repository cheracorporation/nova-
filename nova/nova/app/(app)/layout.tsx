import Link from 'next/link';
import { Suspense } from 'react';
import { ErrorBanner } from '@/components/client';
import { session } from '@/lib/supabase';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me } = await session();
  const signOut = <form action="/auth/signout" method="post"><button className="ghost">Sign out</button></form>;
  if (me.status !== 'active') {
    return (
      <div className="center">
        <h1>Your account is {me.status}</h1>
        <p className="muted">Contact the platform owner for access.</p>
        {signOut}
      </div>
    );
  }
  return (
    <div className="shell">
      <nav>
        <div className="brand">NOVA</div>
        <Link href="/">Thought Feed</Link>
        <Link href="/groups">Explore Groups</Link>
        <Link href="/messages">Messages</Link>
        <Link href="/assistant">Assistant</Link>
        <Link href="/profile">Profile</Link>
        {me.is_owner && <Link href="/admin">Super Admin</Link>}
        {signOut}
      </nav>
      <main>
        <Suspense><ErrorBanner /></Suspense>
        {children}
      </main>
    </div>
  );
}
