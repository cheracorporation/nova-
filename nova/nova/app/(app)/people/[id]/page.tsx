import Link from 'next/link';
import { notFound } from 'next/navigation';
import { session, when } from '@/lib/supabase';

export default async function PublicProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await session();
  const { data: person } = await supabase.from('profiles')
    .select('id, name, bio, avatar_url, created_at, status').eq('id', id).eq('status', 'active').maybeSingle();
  if (!person) notFound();
  if (person.id === me.id) return <><p className="muted">This is your profile.</p><Link href="/profile">Edit your profile ↗</Link></>;

  const [{ data: memberships }, { data: thoughts }] = await Promise.all([
    supabase.from('memberships').select('group_id, role, group:groups(id, name, category)')
      .eq('user_id', id).eq('status', 'active').order('created_at', { ascending: false }).limit(30),
    supabase.from('thoughts').select('id, body, created_at, topic_id, topic:topics(title)')
      .eq('author_id', id).order('created_at', { ascending: false }).limit(10),
  ]);

  return (
    <div className="public-profile-page">
      <Link href="/people" className="back-link">← Member directory</Link>
      <section className="public-profile-hero">
        <div className="public-profile-avatar" style={person.avatar_url ? { backgroundImage: `url("${person.avatar_url}")` } : undefined}>{!person.avatar_url && person.name.slice(0,1).toUpperCase()}</div>
        <div><p className="eyebrow">NOVA MEMBER</p><h1>{person.name}</h1><p className="muted">Member since {when(person.created_at)}</p>{person.bio && <p className="public-profile-bio">{person.bio}</p>}</div>
      </section>
      <section className="profile-section"><div className="profile-section-heading"><div><h2>Communities</h2><p className="muted">Groups visible to you and this member.</p></div></div>
        {memberships?.length ? <div className="profile-groups">{memberships.map((m: any) => <Link href={`/groups/${m.group_id}`} key={m.group_id} className="profile-group"><span className="profile-group-mark">{m.group?.name?.slice(0,1).toUpperCase() ?? 'N'}</span><span><strong>{m.group?.name ?? 'Community'}</strong><small>{m.group?.category ?? 'General'}</small></span><span className="profile-arrow">↗</span></Link>)}</div> : <p className="muted">No shared communities to display yet.</p>}
      </section>
      <section className="profile-section"><div className="profile-section-heading"><div><h2>Recent thoughts</h2><p className="muted">Contributions visible in your communities.</p></div></div>
        {thoughts?.length ? <div className="profile-thoughts">{thoughts.map((t: any) => <Link href={`/topics/${t.topic_id}`} key={t.id} className="profile-thought"><small>{t.topic?.title ?? 'Discussion'} · {when(t.created_at)}</small><p>{t.body.length > 220 ? t.body.slice(0,220) + '…' : t.body}</p></Link>)}</div> : <p className="muted">No visible thoughts yet.</p>}
      </section>
      <p className="privacy-note">Private group activity and direct messages are not shown on public profiles.</p>
    </div>
  );
}
