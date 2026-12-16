import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Action } from '@/components/ui';
import { session, when } from '@/lib/supabase';

export default async function Group({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await session();
  const { data: g } = await supabase.from('groups').select('*').eq('id', id).maybeSingle();
  if (!g) notFound();
  const { data: m } = await supabase.from('memberships').select('role, status').eq('group_id', id).eq('user_id', me.id).maybeSingle();
  const member = me.is_owner || m?.status === 'active';
  const admin = me.is_owner || (m?.status === 'active' && m.role === 'admin');
  const here = `/groups/${id}`;
  const hidden = { group: id };

  const [{ data: topics }, { data: notices }, { data: polls }, { data: admins }] = await Promise.all([
    supabase.from('topics').select('*, thoughts(count)').eq('group_id', id).order('publish_at', { ascending: false }),
    supabase.from('announcements').select('*').eq('group_id', id).order('created_at', { ascending: false }).limit(5),
    supabase.from('polls').select('*, poll_options(id, label), poll_votes(option_id, user_id)').eq('group_id', id).order('created_at', { ascending: false }),
    supabase.from('memberships').select('user:profiles!memberships_user_id_fkey(name)').eq('group_id', id).eq('role', 'admin').eq('status', 'active'),
  ]);
  const now = Date.now();
  const scheduled = (t: any) => Date.parse(t.publish_at) > now;
  const closed = (t: any) => t.deadline && Date.parse(t.deadline) <= now;

  const topicCard = (t: any) => (
    <div key={t.id} className="card">
      <Link href={`/topics/${t.id}`}><b>{t.title}</b></Link>
      <div className="muted">
        {scheduled(t) ? `Scheduled for ${when(t.publish_at)}` : `Assigned ${when(t.publish_at)}`}
        {t.deadline && ` · deadline ${when(t.deadline)}`} · {t.thoughts?.[0]?.count ?? 0} thoughts
      </div>
    </div>
  );

  return (
    <>
      <div className="row">{g.logo_url && <img className="logo" src={g.logo_url} alt="" />}<h1>{g.name}</h1></div>
      <p className="muted">{g.category} · {g.privacy === 'invite' ? 'invite-only' : g.privacy} · created {when(g.created_at)}
        {admins?.length ? ` · admins: ${admins.map((a: any) => a.user?.name).filter(Boolean).join(', ')}` : ''}</p>
      <p>{g.description}</p>
      {g.rules && <details><summary>Group rules</summary><div className="card"><p>{g.rules}</p></div></details>}

      <div className="row">
        {member && <Link href={`${here}/chat`}>Group chat</Link>}
        {admin && <Link href={`${here}/manage`}>Manage group</Link>}
        {m?.status === 'active'
          ? <Action op="leave" back={here} hidden={hidden}><button className="ghost">Leave group</button></Action>
          : m?.status === 'pending' ? <small>Your request is waiting for approval.</small>
          : g.privacy === 'invite' && m?.status !== 'invited'
            ? <small>Invitation required to join this community.</small>
            : <Action op="join" back={here} hidden={hidden}><button>{g.privacy === 'private' && !m ? 'Request to join' : m?.status === 'invited' ? 'Accept invitation' : 'Join'}</button></Action>}
      </div>

      {member && (
        <>
          {notices?.map((n: any) => (
            <div key={n.id} className="card pinned">
              📣 {n.body}
              {admin && <Action op="deleteAnnouncement" back={here} hidden={{ id: n.id }}><button className="ghost">Delete</button></Action>}
            </div>
          ))}
          <h2>Open topics</h2>
          {topics?.filter((t: any) => !closed(t)).map(topicCard)}
          {!topics?.length && <p className="muted">No topics assigned yet.</p>}
          {topics?.some(closed) && <><h2>Archive</h2>{topics.filter(closed).map(topicCard)}</>}

          <h2>Polls</h2>
          {polls?.map((p: any) => (
            <div key={p.id} className="card">
              <b>{p.question}</b>
              {p.poll_options.map((o: any) => {
                const votes = p.poll_votes.filter((v: any) => v.option_id === o.id);
                return (
                  <Action key={o.id} op="vote" back={here} hidden={{ id: p.id, option: o.id }}>
                    <button className={votes.some((v: any) => v.user_id === me.id) ? '' : 'ghost'} style={{ marginTop: 6 }}>
                      {o.label} · {votes.length}
                    </button>
                  </Action>
                );
              })}
              {(admin || p.created_by === me.id) &&
                <Action op="deletePoll" back={here} hidden={{ id: p.id }}><button className="ghost">Delete poll</button></Action>}
            </div>
          ))}
          {(admin || g.allow_member_polls) && (
            <details>
              <summary>New poll</summary>
              <Action op="createPoll" back={here} hidden={hidden} className="stack">
                <input name="question" placeholder="Question" required />
                <textarea name="options" placeholder="One option per line (2 to 10)" required />
                <button>Create poll</button>
              </Action>
            </details>
          )}
        </>
      )}
    </>
  );
}
