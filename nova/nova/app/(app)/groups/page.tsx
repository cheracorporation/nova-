import Link from 'next/link';
import { Action } from '@/components/ui';
import { session } from '@/lib/supabase';

type Params = { q?: string; category?: string; sort?: string };
const clean = (value: string) => value.replace(/[,%()_*.'\\\\]/g, ' ').replace(/\s+/g, ' ').trim();

export default async function Groups({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = clean(params.q ?? '');
  const category = clean(params.category ?? '');
  const sort = params.sort === 'popular' ? 'popular' : 'name';
  const { supabase, me } = await session();

  let groupsQuery = supabase.from('groups').select('*');
  if (q) groupsQuery = groupsQuery.or(`name.ilike.%${q}%,category.ilike.%${q}%,description.ilike.%${q}%`);
  if (category) groupsQuery = groupsQuery.eq('category', category);
  if (sort === 'name') groupsQuery = groupsQuery.order('name');
  const [{ data: groups }, { data: mine }, { data: categoryRows }, { data: groupStats }] = await Promise.all([
    groupsQuery,
    supabase.from('memberships').select('group_id, status').eq('user_id', me.id),
    supabase.from('groups').select('category').order('category'),
    supabase.rpc('group_discovery_stats'),
  ]);
  const status = new Map((mine ?? []).map((m: any) => [m.group_id, m.status]));
  const categories = [...new Set((categoryRows ?? []).map((x: any) => x.category).filter(Boolean))].sort();
  const memberCounts = new Map((groupStats ?? []).map((x: any) => [x.group_id, x.member_count]));
  const visible = [...(groups ?? [])];
  if (sort === 'popular') visible.sort((a: any, b: any) => Number(memberCounts.get(b.id) ?? -1) - Number(memberCounts.get(a.id) ?? -1));

  return (
    <div className="groups-page">
      <section className="page-hero groups-hero">
        <div><p className="eyebrow">FIND YOUR PEOPLE</p><h1>Communities for<br/><span>curious minds.</span></h1>
          <p className="hero-copy">Discover conversations worth having. Join a group, share your perspective and learn from people who see the world differently.</p>
          <div className="hero-meta"><span>✦ Thoughtful conversations</span><span>✦ Real communities</span></div>
        </div>
        <div className="hero-orbit" aria-hidden="true"><span className="orbit orbit-one"/><span className="orbit orbit-two"/><span className="orbit-core">N</span><span className="orbit-star star-one">✳</span><span className="orbit-star star-two">✦</span></div>
      </section>

      <div className="section-heading"><div><p className="eyebrow">THE NOVA NETWORK</p><h2>Explore groups</h2><p className="muted">Search by interest, browse categories or discover active communities.</p></div><span className="result-count">{visible.length} communities</span></div>
      <form className="group-discovery-filters" action="/groups">
        <label className="search-bar"><span>⌕</span><input name="q" defaultValue={q} placeholder="Search names, interests and descriptions…" aria-label="Search groups"/></label>
        <select name="category" defaultValue={category} aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map((c: string) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select name="sort" defaultValue={sort} aria-label="Sort communities">
          <option value="name">Name A–Z</option><option value="popular">Most members</option>
        </select>
        <button className="button-primary">Discover <span>→</span></button>
        {(q || category || sort !== 'name') && <Link className="text-link" href="/groups">Clear filters</Link>}
      </form>

      <div className="group-grid">
        {visible.map((g: any, index: number) => (
          <article key={g.id} className="group-card">
            <div className={`group-art art-${index % 5}`}>{g.logo_url ? <img src={g.logo_url} alt="" /> : <span>{(g.name || 'N').slice(0,1).toUpperCase()}</span>}<small>{g.privacy === 'invite' ? 'INVITE ONLY' : g.privacy.toUpperCase()}</small></div>
            <div className="group-card-body">
              <span className="group-category">{g.category || 'COMMUNITY'}</span>
              <h3><Link href={`/groups/${g.id}`}>{g.name}</Link></h3>
              <p>{g.description || 'A place to exchange ideas and connect with the community.'}</p>
              {memberCounts.get(g.id) != null && <div className="group-discovery-stats">{String(memberCounts.get(g.id))} active members</div>}
              <div className="group-card-footer">
                {status.get(g.id) === 'active' ? <span className="member-state">✓ Member</span>
                  : status.get(g.id) === 'pending' ? <span className="member-state pending-state">◷ Request pending</span>
                  : g.privacy === 'invite' && status.get(g.id) !== 'invited' ? <span className="member-state pending-state">Invitation required</span> : <Action op="join" back="/groups" hidden={{ group: g.id }}><button className="button-secondary">{status.get(g.id) === 'invited' ? 'Accept invite' : g.privacy === 'private' ? 'Request to join' : 'Join group'} <span>→</span></button></Action>}
                <Link className="text-link" href={`/groups/${g.id}`}>View group ↗</Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && <div className="empty-state"><span>◎</span><h3>No communities found</h3><p>Try another keyword or clear your filters to explore every community.</p><Link href="/groups">Reset discovery ↗</Link></div>}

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
