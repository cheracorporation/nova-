import Link from 'next/link';
import { Action } from '@/components/ui';
import { session } from '@/lib/supabase';

export default async function Groups({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? '';
  const { supabase, me } = await session();
  let query = supabase.from('groups').select('*').order('name');
  if (q) query = query.ilike('name', `%${q.replace(/[%_\\\\]/g, '\\\\$&')}%`);
  const [{ data: groups }, { data: mine }] = await Promise.all([
    query, supabase.from('memberships').select('group_id, status').eq('user_id', me.id),
  ]);
  const status = new Map((mine ?? []).map((m: any) => [m.group_id, m.status]));

  return (
    <div className="groups-page">
      <section className="page-hero groups-hero">
        <div><p className="eyebrow">FIND YOUR PEOPLE</p><h1>Communities for<br/><span>curious minds.</span></h1>
          <p className="hero-copy">Discover conversations worth having. Join a group, share your perspective and learn from people who see the world differently.</p>
          <div className="hero-meta"><span>✦ Thoughtful conversations</span><span>✦ Real communities</span></div>
        </div>
        <div className="hero-orbit" aria-hidden="true"><span className="orbit orbit-one"/><span className="orbit orbit-two"/><span className="orbit-core">N</span><span className="orbit-star star-one">✳</span><span className="orbit-star star-two">✦</span></div>
      </section>

      <div className="section-heading"><div><p className="eyebrow">THE NOVA NETWORK</p><h2>Explore groups</h2><p className="muted">Find a space that matches your interests.</p></div><span className="result-count">{groups?.length ?? 0} communities</span></div>
      <form className="search-bar" action="/groups"><span>⌕</span><input name="q" defaultValue={q} placeholder="Search by group name..." aria-label="Search groups"/><button className="button-primary">Search <span>→</span></button></form>

      <div className="group-grid">
        {groups?.map((g: any, index: number) => (
          <article key={g.id} className="group-card">
            <div className={`group-art art-${index % 5}`}>{g.logo_url ? <img src={g.logo_url} alt="" /> : <span>{(g.name || 'N').slice(0,1).toUpperCase()}</span>}<small>{g.privacy === 'invite' ? 'INVITE ONLY' : g.privacy.toUpperCase()}</small></div>
            <div className="group-card-body">
              <span className="group-category">{g.category || 'COMMUNITY'}</span>
              <h3><Link href={`/groups/${g.id}`}>{g.name}</Link></h3>
              <p>{g.description || 'A place to exchange ideas and connect with the community.'}</p>
              <div className="group-card-footer">
                {status.get(g.id) === 'active' ? <span className="member-state">✓ Member</span>
                  : status.get(g.id) === 'pending' ? <span className="member-state pending-state">◷ Request pending</span>
                  : <Action op="join" back="/groups" hidden={{ group: g.id }}><button className="button-secondary">{status.get(g.id) === 'invited' ? 'Accept invite' : g.privacy === 'private' ? 'Request to join' : g.privacy === 'invite' ? 'Invite only' : 'Join group'} <span>→</span></button></Action>}
                <Link className="text-link" href={`/groups/${g.id}`}>View group ↗</Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!groups?.length && <div className="empty-state"><span>◎</span><h3>No communities found</h3><p>{q ? 'Try another search term.' : 'Your network is waiting for its first community.'}</p></div>}

      {me.is_owner ? (
        <section id="create-group" className="create-panel">
          <div className="create-intro"><p className="eyebrow">BUILD YOUR COMMUNITY</p><h2>Have a topic<br/>worth exploring?</h2><p>Create a group and bring the right people together. You’ll become its owner and can appoint group administrators later.</p><div className="create-perks"><span>✦ Assign discussion topics</span><span>✦ Invite and manage members</span><span>✦ Start a group conversation</span></div></div>
          <div className="create-form-wrap"><h3>Create a new group</h3><p className="muted">Start with the basics. You can change these anytime.</p>
            <Action op="createGroup" back="/groups" className="create-form">
              <label>Group name<input name="name" placeholder="e.g. The Philosophy Room" required maxLength={80}/></label>
              <label>Category<input name="category" placeholder="e.g. Philosophy, Technology" maxLength={60}/></label>
              <label>Description<textarea name="description" placeholder="What will people explore here?" maxLength={500}/></label>
              <label>Who can join?<select name="privacy" defaultValue="public" aria-label="Group privacy"><option value="public">Public · anyone can join</option><option value="private">Private · approval required</option><option value="invite">Invite-only · invitation required</option></select></label>
              <button className="button-primary create-submit">Create group <span>→</span></button>
            </Action>
          </div>
        </section>
      ) : (
        <section className="owner-hint"><span className="owner-hint-icon">♛</span><div><strong>Want to create a community?</strong><p>Group creation is currently reserved for the NOVA Super Admin. Your account is signed in, but it has not been granted the owner role yet.</p></div><Link href="/profile">View profile ↗</Link></section>
      )}
    </div>
  );
}
