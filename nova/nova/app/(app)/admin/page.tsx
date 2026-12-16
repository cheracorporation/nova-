import { notFound } from 'next/navigation';
import { Action, Reports } from '@/components/ui';
import { session, when } from '@/lib/supabase';

const FLAGS = [
  ['registration_open', 'New sign-ups are active immediately'], ['chat_enabled', 'Group chat'],
  ['dm_enabled', 'Private messages'], ['polls_enabled', 'Polls'], ['attachments_enabled', 'Attachments'], ['bot_enabled', 'AI assistant'],
];

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? '';
  const { supabase, me } = await session();
  if (!me.is_owner) notFound();
  let users = supabase.from('profiles').select('*, user_emails(email)').order('created_at', { ascending: false }).limit(100);
  if (q) users = users.ilike('name', `%${q.replace(/[%_\\]/g, '\\$&')}%`);
  const [{ data: stats }, { data: people }, { data: settings }, { data: reports }, { data: log }, { data: notices }] = await Promise.all([
    supabase.rpc('platform_stats'), users,
    supabase.from('settings').select('*').single(),
    supabase.from('reports').select('*').eq('status', 'open').order('created_at'),
    supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(50),
    supabase.from('announcements').select('*').is('group_id', null).order('created_at', { ascending: false }),
  ]);

  return (
    <>
      <h1>Super Admin</h1>
      <div className="grid">{Object.entries(stats ?? {}).map(([k, v]) =>
        <div key={k} className="card"><b>{String(v)}</b>{k.replaceAll('_', ' ')}</div>)}</div>
      <p><a href="/api/export">Export platform data (JSON)</a></p>

      <h2>Open reports</h2>
      <Reports reports={reports ?? []} back="/admin" />

      <h2>Platform announcement</h2>
      <Action op="announce" back="/admin" className="stack">
        <textarea name="body" required maxLength={2000} />
        <button>Publish to everyone</button>
      </Action>
      {notices?.map((n: any) => (
        <div key={n.id} className="card row">
          <span style={{ flex: 1 }}>{n.body}</span>
          <Action op="deleteAnnouncement" back="/admin" hidden={{ id: n.id }}><button className="ghost">Delete</button></Action>
        </div>
      ))}

      <h2>Features and registration</h2>
      <Action op="settings" back="/admin" className="stack">
        {FLAGS.map(([key, label]) =>
          <label key={key}><input type="checkbox" name={key} defaultChecked={settings?.[key]} /> {label}</label>)}
        <button>Save</button>
      </Action>

      <h2>Users</h2>
      <form className="row"><input name="q" defaultValue={q} placeholder="Search by name" /><button className="ghost">Search</button></form>
      {people?.map((p: any) => (
        <div key={p.id} className="card row">
          <span style={{ flex: 1 }}>{p.name} <small>{p.user_emails?.email} · {p.is_owner ? 'owner' : p.status}</small></span>
          {!p.is_owner && (
            <Action op="status" back="/admin" hidden={{ id: p.id }} className="row">
              <select name="status" defaultValue={p.status} aria-label="Account status">
                <option value="active">active</option><option value="pending">pending</option>
                <option value="suspended">suspended</option><option value="banned">banned</option>
              </select>
              <button className="ghost">Apply</button>
            </Action>
          )}
        </div>
      ))}

      <h2>Audit log (latest 50)</h2>
      {log?.map((l: any) => (
        <details key={l.id}>
          <summary>{when(l.created_at)} · {l.action}</summary>
          <small>actor {l.actor_id ?? 'system'} · {JSON.stringify(l.detail)}</small>
        </details>
      ))}
    </>
  );
}
