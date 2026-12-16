import Link from 'next/link';
import { Action } from '@/components/ui';
import { session, when } from '@/lib/supabase';

export default async function Profile() {
  const { me, supabase } = await session();
  const [{ data: memberships }, { count: thoughtCount }, { count: commentCount }, { data: recent }] = await Promise.all([
    supabase.from('memberships').select('group_id, role, status, group:groups(id, name, category, logo_url)')
      .eq('user_id', me.id).eq('status', 'active').order('created_at', { ascending: false }),
    supabase.from('thoughts').select('id', { count: 'exact', head: true }).eq('author_id', me.id),
    supabase.from('comments').select('id', { count: 'exact', head: true }).eq('author_id', me.id),
    supabase.from('thoughts').select('id, body, created_at, topic_id, topic:topics(title)')
      .eq('author_id', me.id).order('created_at', { ascending: false }).limit(5),
  ]);

  return (
    <>
      <section className="profile-hero">
        <div className="profile-identity">
          <div className="profile-avatar" style={me.avatar_url ? { backgroundImage: `url("${me.avatar_url}")` } : undefined}>
            {!me.avatar_url && (me.name || 'N').slice(0, 1).toUpperCase()}
          </div>
          <div><p className="eyebrow">YOUR NOVA IDENTITY</p><h1>{me.name}<span>.</span></h1>
            <p className="muted">{me.is_owner ? 'Super Admin' : 'Community member'} · Joined {when(me.created_at)}</p>
            {me.bio && <p className="profile-bio">{me.bio}</p>}
          </div>
        </div>
        <div className="profile-metrics">
          <div><strong>{thoughtCount ?? 0}</strong><span>thoughts</span></div>
          <div><strong>{commentCount ?? 0}</strong><span>comments</span></div>
          <div><strong>{memberships?.length ?? 0}</strong><span>groups</span></div>
        </div>
      </section>

      <section className="profile-section">
        <div className="profile-section-heading"><div><h2>Edit your profile</h2><p className="muted">Let people know who you are.</p></div></div>
        <Action op="profile" back="/profile" className="profile-form">
          <label>Display name<input name="name" defaultValue={me.name} required maxLength={80} /></label>
          <label>About you<textarea name="bio" defaultValue={me.bio} maxLength={500} placeholder="A little about yourself…" /></label>
          <label>Avatar image URL<input name="avatar_url" type="url" defaultValue={me.avatar_url ?? ''} placeholder="https://example.com/avatar.jpg" /></label>
          <small>Use a public HTTPS image URL. Leave blank to use your initial.</small>
          <button>Save changes</button>
        </Action>
      </section>

      <section className="profile-section">
        <div className="profile-section-heading"><div><h2>Your communities</h2><p className="muted">Groups you are an active member of.</p></div><Link href="/groups">Explore groups ↗</Link></div>
        {memberships?.length ? <div className="profile-groups">
          {memberships.map((m: any) => <Link href={`/groups/${m.group_id}`} key={m.group_id} className="profile-group">
            <span className="profile-group-mark">{m.group?.name?.slice(0, 1).toUpperCase() ?? 'N'}</span>
            <span><strong>{m.group?.name ?? 'Community'}</strong><small>{m.group?.category ?? 'General'} · {m.role}</small></span>
            <span className="profile-arrow">↗</span>
          </Link>)}
        </div> : <p className="muted">You haven’t joined a community yet.</p>}
      </section>

      <section className="profile-section">
        <div className="profile-section-heading"><div><h2>Your recent thoughts</h2><p className="muted">Your latest contributions to NOVA.</p></div></div>
        {recent?.length ? <div className="profile-thoughts">
          {recent.map((t: any) => <Link href={`/topics/${t.topic_id}`} key={t.id} className="profile-thought">
            <small>{t.topic?.title ?? 'Discussion'} · {when(t.created_at)}</small><p>{t.body.length > 220 ? t.body.slice(0, 220) + '…' : t.body}</p>
          </Link>)}
        </div> : <p className="muted">Your first thought is waiting to be written.</p>}
      </section>
    </>
  );
}
