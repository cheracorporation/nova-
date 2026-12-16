import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Action, Reports } from '@/components/ui';
import { session, when } from '@/lib/supabase';

const FLAGS = [
  ['registration_open', 'New sign-ups are active immediately'], ['chat_enabled', 'Group chat'],
  ['dm_enabled', 'Private messages'], ['polls_enabled', 'Polls'], ['attachments_enabled', 'Attachments'], ['bot_enabled', 'AI assistant'],
];
const STATUSES = ['all', 'active', 'pending', 'suspended', 'banned'];
const pageHref = (page: number, q: string, status: string) =>
  `/admin?page=${page}&q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`;

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const params = await searchParams;
  const q = (params.q ?? '').trim().slice(0, 80);
  const status = STATUSES.includes(params.status ?? 'all') ? (params.status ?? 'all') : 'all';
  const page = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? '1', 10) || 1));
  const pageSize = 25;
  const { supabase, me } = await session();
  if (!me.is_owner) notFound();

  let users = supabase.from('profiles').select('*, user_emails(email)', { count: 'exact' }).order('created_at', { ascending: false });
  if (q) users = users.ilike('name', `%${q.replace(/[%_\\\\]/g, '\\\\$&')}%`);
  if (status !== 'all') users = users.eq('status', status);
  users = users.range((page - 1) * pageSize, page * pageSize - 1);

  const [{ data: stats }, { data: people, count: userCount }, { data: settings }, { data: reports }, { data: log }, { data: notices }, { data: groups }] = await Promise.all([
    supabase.rpc('platform_stats'), users,
    supabase.from('settings').select('*').single(),
    supabase.from('reports').select('*').eq('status', 'open').order('created_at'),
    supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(50),
    supabase.from('announcements').select('*').is('group_id', null).order('created_at', { ascending: false }),
    supabase.from('groups').select('id, name, category, privacy, created_at, memberships(count), topics(count)').order('created_at', { ascending: false }).limit(30),
  ]);
  const pages = Math.max(1, Math.ceil((userCount ?? 0) / pageSize));

  return (
    <div className="admin-dashboard">
      <section className="admin-hero"><div><p className="eyebrow">NOVA CONTROL ROOM</p><h1>Super Admin<span>.</span></h1><p className="muted">Platform health, community operations and member safety.</p></div><a href="/api/export" className="button-secondary">Export data ↓</a></section>
      <section className="admin-stat-grid">{Object.entries(stats ?? {}).map(([k, v]) =>
        <div key={k} className="admin-stat card"><strong>{String(v)}</strong><span>{k.replaceAll('_', ' ')}</span></div>)}</section>

      <section className="admin-section"><div className="admin-section-heading"><div><h2>Safety & moderation</h2><p className="muted">Review reports submitted by community members.</p></div><span className="admin-counter">{reports?.length ?? 0} open</span></div>
        <Reports reports={reports ?? []} back="/admin" />
      </section>

      <section className="admin-section"><div className="admin-section-heading"><div><h2>Community operations</h2><p className="muted">Recently created groups and their activity.</p></div><Link href="/groups">Explore all groups ↗</Link></div>
        <div className="admin-group-list">{groups?.map((g: any) => <Link className="admin-group-row" href={`/groups/${g.id}/manage`} key={g.id}>
          <span className="admin-group-icon">{g.name.slice(0,1).toUpperCase()}</span><span className="admin-group-name"><strong>{g.name}</strong><small>{g.category} · {g.privacy}</small></span>
          <span className="admin-group-meta">{g.memberships?.[0]?.count ?? 0} members</span><span className="admin-group-meta">{g.topics?.[0]?.count ?? 0} topics</span><span>↗</span>
        </Link>)}</div>
      </section>

      <section className="admin-section"><div className="admin-section-heading"><div><h2>Platform announcements</h2><p className="muted">Publish an update to every active member.</p></div></div>
        <Action op="announce" back="/admin" className="admin-announcement-form"><textarea name="body" required maxLength={2000} placeholder="Write a platform-wide announcement…"/><button>Publish announcement</button></Action>
        {notices?.map((n: any) => <div key={n.id} className="admin-notice-row"><span>{n.body}</span><small>{when(n.created_at)}</small><Action op="deleteAnnouncement" back="/admin" hidden={{ id: n.id }}><button className="ghost">Delete</button></Action></div>)}
      </section>

      <section className="admin-section"><div className="admin-section-heading"><div><h2>Platform controls</h2><p className="muted">Turn platform capabilities on or off.</p></div></div>
        <Action op="settings" back="/admin" className="admin-feature-grid">
          {FLAGS.map(([key, label]) => <label key={key} className="admin-feature-toggle"><input type="checkbox" name={key} defaultChecked={settings?.[key]} /><span>{label}</span></label>)}
          <button>Save platform settings</button>
        </Action>
      </section>

      <section className="admin-section"><div className="admin-section-heading"><div><h2>Member directory</h2><p className="muted">Search, filter and manage platform accounts.</p></div><span className="admin-counter">{userCount ?? 0} results</span></div>
        <form className="admin-user-filters" action="/admin"><input name="q" defaultValue={q} placeholder="Search member name…"/><select name="status" defaultValue={status}><option value="all">All statuses</option>{STATUSES.slice(1).map(x => <option key={x} value={x}>{x}</option>)}</select><button>Apply filters</button></form>
        <div className="admin-user-list">{people?.map((p: any) => <div key={p.id} className="admin-user-row">
          <span className="admin-user-avatar">{p.name?.slice(0,1).toUpperCase() ?? 'N'}</span><span className="admin-user-info"><strong>{p.name}</strong><small>{p.user_emails?.email ?? 'Email unavailable'} · {p.is_owner ? 'Super Admin' : p.status}</small></span>
          {!p.is_owner && <Action op="status" back={pageHref(page, q, status)} hidden={{ id: p.id }} className="admin-user-actions"><select name="status" defaultValue={p.status} aria-label={`Status for ${p.name}`}>{STATUSES.slice(1).map(x => <option key={x} value={x}>{x}</option>)}</select><button className="ghost">Update</button></Action>}
        </div>)}</div>
        <div className="admin-pagination"><span>Page {page} of {pages}</span><div>{page > 1 && <Link href={pageHref(page - 1, q, status)}>← Previous</Link>}{page < pages && <Link href={pageHref(page + 1, q, status)}>Next →</Link>}</div></div>
      </section>

      <section className="admin-section"><div className="admin-section-heading"><div><h2>Audit trail</h2><p className="muted">Latest 50 administrative and structural events.</p></div></div>
        <div className="admin-audit-list">{log?.map((l: any) => <details key={l.id}><summary>{when(l.created_at)} · {l.action}</summary><small>Actor {l.actor_id ?? 'system'} · {JSON.stringify(l.detail)}</small></details>)}</div>
      </section>
    </div>
  );
}
