import Link from 'next/link';
import { Action } from '@/components/ui';
import { session } from '@/lib/supabase';

export default async function Groups({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? '';
  const { supabase, me } = await session();
  let query = supabase.from('groups').select('*').order('name');
  if (q) query = query.ilike('name', `%${q.replace(/[%_\\]/g, '\\$&')}%`);
  const [{ data: groups }, { data: mine }] = await Promise.all([
    query, supabase.from('memberships').select('group_id, status').eq('user_id', me.id),
  ]);
  const status = new Map((mine ?? []).map((m: any) => [m.group_id, m.status]));

  return (
    <>
      <h1>Explore Groups</h1>
      <form className="row"><input name="q" defaultValue={q} placeholder="Search groups" /><button className="ghost">Search</button></form>
      {groups?.map((g: any) => (
        <div key={g.id} className="card row">
          {g.logo_url ? <img className="logo" src={g.logo_url} alt="" /> : <span className="logo" />}
          <div style={{ flex: 1 }}>
            <Link href={`/groups/${g.id}`}><b>{g.name}</b></Link>
            <div className="muted">{g.category} · {g.privacy === 'invite' ? 'invite-only' : g.privacy}</div>
            <div>{g.description}</div>
          </div>
          {status.get(g.id) === 'active' ? <small>Member</small>
            : status.get(g.id) === 'pending' ? <small>Requested</small>
            : <Action op="join" back="/groups" hidden={{ group: g.id }}>
                <button>{status.get(g.id) === 'invited' ? 'Accept invite' : g.privacy === 'private' ? 'Request to join' : 'Join'}</button>
              </Action>}
        </div>
      ))}
      {me.is_owner && (
        <>
          <h2>Create a group</h2>
          <Action op="createGroup" back="/groups" className="stack">
            <input name="name" placeholder="Group name" required maxLength={80} />
            <input name="category" placeholder="Category" />
            <textarea name="description" placeholder="Description" />
            <select name="privacy" aria-label="Privacy">
              <option value="public">Public</option><option value="private">Private</option><option value="invite">Invite-only</option>
            </select>
            <button>Create group</button>
          </Action>
        </>
      )}
    </>
  );
}
