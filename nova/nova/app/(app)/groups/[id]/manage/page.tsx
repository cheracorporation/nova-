import { notFound } from 'next/navigation';
import { Action, Reports } from '@/components/ui';
import { session } from '@/lib/supabase';

export default async function Manage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await session();
  // group_stats raises unless the caller administers this group.
  const { data: stats } = await supabase.rpc('group_stats', { g: id });
  if (!stats) notFound();
  const [{ data: g }, { data: members }, { data: reports }] = await Promise.all([
    supabase.from('groups').select('*').eq('id', id).single(),
    supabase.from('memberships').select('user_id, role, status, user:profiles!memberships_user_id_fkey(name)').eq('group_id', id).order('created_at'),
    supabase.from('reports').select('*').eq('group_id', id).eq('status', 'open'),
  ]);
  const here = `/groups/${id}/manage`;
  const hidden = { group: id };
  const who = (m: any) => ({ group: id, id: m.user_id });

  return (
    <>
      <h1>Manage {g.name}</h1>
      <div className="grid">{Object.entries(stats).map(([k, v]) =>
        <div key={k} className="card"><b>{String(v)}</b>{k.replaceAll('_', ' ')}</div>)}</div>

      <h2>Assign a topic</h2>
      <Action op="createTopic" back={here} hidden={hidden} className="stack">
        <input name="title" placeholder="Topic title" required maxLength={200} />
        <textarea name="description" placeholder="Description" />
        <textarea name="guidelines" placeholder="Discussion guidelines" />
        <label>Publish at (IST, blank = now) <input type="datetime-local" name="publish_at" /></label>
        <label>Deadline (IST, optional) <input type="datetime-local" name="deadline" /></label>
        <button>Save topic</button>
      </Action>

      <h2>Announcement</h2>
      <Action op="announce" back={here} hidden={hidden} className="stack">
        <textarea name="body" required maxLength={2000} />
        <button>Post announcement</button>
      </Action>

      <h2>Members</h2>
      <Action op="invite" back={here} hidden={hidden} className="row">
        <input type="email" name="email" placeholder="Email of a registered user" required />
        <button>Invite</button>
      </Action>
      {members?.map((m: any) => (
        <div key={m.user_id} className="card row">
          <span style={{ flex: 1 }}>{m.user.name} <small>{m.role === 'admin' ? 'admin' : m.status}</small></span>
          {m.status === 'pending' && <>
            <Action op="approve" back={here} hidden={who(m)}><button>Approve</button></Action>
            <Action op="reject" back={here} hidden={who(m)}><button className="ghost">Reject</button></Action>
          </>}
          {me.is_owner && m.status === 'active' &&
            <Action op={m.role === 'admin' ? 'demote' : 'promote'} back={here} hidden={who(m)}>
              <button className="ghost">{m.role === 'admin' ? 'Remove admin role' : 'Make admin'}</button>
            </Action>}
          {m.status !== 'pending' && <Action op="remove" back={here} hidden={who(m)}><button className="ghost">Remove</button></Action>}
        </div>
      ))}

      <h2>Open reports</h2>
      <Reports reports={reports ?? []} back={here} />

      <h2>Settings</h2>
      <Action op="editGroup" back={here} hidden={hidden} className="stack">
        <input name="name" defaultValue={g.name} required maxLength={80} />
        <input name="category" defaultValue={g.category} />
        <textarea name="description" defaultValue={g.description} placeholder="Description" />
        <textarea name="rules" defaultValue={g.rules} placeholder="Group rules" />
        <select name="privacy" defaultValue={g.privacy} aria-label="Privacy">
          <option value="public">Public</option><option value="private">Private</option><option value="invite">Invite-only</option>
        </select>
        <label><input type="checkbox" name="multiple" defaultChecked={g.allow_multiple_thoughts} /> Allow several thoughts per topic</label>
        <label><input type="checkbox" name="attach" defaultChecked={g.allow_attachments} /> Allow attachments</label>
        <label><input type="checkbox" name="polls" defaultChecked={g.allow_member_polls} /> Members may create polls</label>
        <button>Save settings</button>
      </Action>
      <Action op="logo" back={here} hidden={hidden} className="row">
        <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required />
        <button className="ghost">Upload logo (max 1 MB)</button>
      </Action>

      {me.is_owner && (
        <>
          <h2>Delete group</h2>
          <Action op="deleteGroup" back={here} hidden={hidden} className="row">
            <input name="confirm" placeholder="Type DELETE" />
            <button className="danger">Delete permanently</button>
          </Action>
        </>
      )}
    </>
  );
}
