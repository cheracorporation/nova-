import Link from 'next/link';
import { Suspense } from 'react';
import { ErrorBanner, Live } from '@/components/client';
import { session } from '@/lib/supabase';

const primary = [
  { href: '/', icon: '◫', label: 'Thought feed' },
  { href: '/groups', icon: '◎', label: 'Explore groups' },
  { href: '/people', icon: '♧', label: 'People' },
  { href: '/messages', icon: '▤', label: 'Messages' },
  { href: '/notifications', icon: '◌', label: 'Notifications' },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, supabase } = await session();
  const { count: unreadNotifications } = await supabase.from('notifications')
    .select('id', { count: 'exact', head: true }).eq('recipient_id', me.id).is('read_at', null);
  const signOut = <form action="/auth/signout" method="post"><button className="signout">↗ <span>Sign out</span></button></form>;
  if (me.status !== 'active') {
    return (
      <div className="access-screen">
        <div className="access-card">
          <div className="brand-mark">N</div>
          <p className="eyebrow">NOVA ACCOUNT</p>
          <h1>Your account is {me.status}</h1>
          <p className="muted">Your account does not currently have access. Contact the platform owner if you believe this is a mistake.</p>
          {signOut}
        </div>
      </div>
    );
  }
  return (
    <div className="app-shell">\n      <Live table="notifications" filter={`recipient_id=eq.${me.id}`} />
      <aside className="sidebar">
        <Link href="/" className="brand-lockup">
          <span className="brand-mark">N</span>
          <span><strong>NOVA</strong><small>THINK · CONNECT · GROW</small></span>
        </Link>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {primary.map((item) => <Link key={item.href} href={item.href}><span className="nav-icon">{item.icon}</span>{item.label}{item.href === '/notifications' && !!unreadNotifications && <span className="nav-count">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}</Link>)}
          <Link href="/assistant"><span className="nav-icon">✳</span>AI assistant</Link>
          <Link href="/profile"><span className="nav-icon">◉</span>My profile</Link>
          {me.is_owner && <><div className="sidebar-label admin-label">OWNER TOOLS</div><Link href="/admin" className="owner-link"><span className="nav-icon">♛</span>Super Admin</Link></>}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><span className="online-dot" /> Your space to think out loud.</div>
          <div className="account-chip">
            <span className="avatar">{(me.name || 'N').slice(0,1).toUpperCase()}</span>
            <span className="account-name"><strong>{me.name}</strong><small>{me.is_owner ? 'Super Admin' : 'Community member'}</small></span>
            {signOut}
          </div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div><span className="topbar-kicker">YOUR COMMUNITY, YOUR PERSPECTIVE</span><strong>Welcome back, {me.name?.split(' ')[0] || 'there'}</strong></div>
          <div className="topbar-actions"><Link href="/groups" className="topbar-link">Discover groups <span>↗</span></Link><span className="topbar-avatar">{(me.name || 'N').slice(0,1).toUpperCase()}</span></div>
        </header>
        <main className="page-content">
          <Suspense><ErrorBanner /></Suspense>
          {children}
          <footer className="page-footer"><span>© {new Date().getFullYear()} NOVA</span><span>A better conversation starts with a thought.</span></footer>
        </main>
      </div>
    </div>
  );
}
