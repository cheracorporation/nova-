import Link from 'next/link';
import { session } from '@/lib/supabase';

export default async function People({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim().slice(0, 80) ?? '';
  const { supabase, me } = await session();
  let query = supabase.from('profiles').select('id, name, bio, avatar_url, created_at', { count: 'exact' })
    .eq('status', 'active').neq('id', me.id).order('name').limit(48);
  if (q) query = query.ilike('name', `%${q.replace(/[%_\\\\]/g, '\\\\$&')}%`);
  const { data: people, count } = await query;

  return (
    <div className="people-page">
      <section className="people-hero"><p className="eyebrow">MEET THE COMMUNITY</p><h1>People make<br/><span>the conversation.</span></h1><p className="muted">Find curious minds, discover new perspectives and start a thoughtful conversation.</p></section>
      <div className="section-heading"><div><h2>Member directory</h2><p className="muted">{count ?? 0} members found</p></div></div>
      <form className="people-search" action="/people"><input name="q" defaultValue={q} placeholder="Search members by name…" aria-label="Search members"/><button>Search</button>{q && <Link href="/people">Clear</Link>}</form>
      <div className="people-grid">{people?.map((p: any) => <article className="person-card" key={p.id}>
        <Link href={`/people/${p.id}`} className="person-main">
          <span className="person-avatar" style={p.avatar_url ? { backgroundImage: `url("${p.avatar_url}")` } : undefined}>{!p.avatar_url && p.name.slice(0,1).toUpperCase()}</span>
          <span className="person-copy"><strong>{p.name}</strong><small>{p.bio || 'NOVA community member'}</small></span>
        </Link>
        <Link className="person-link" href={`/people/${p.id}`}>View profile ↗</Link>
      </article>)}</div>
      {!people?.length && <div className="empty-state"><span>◉</span><h3>No members found</h3><p>Try a different name or clear your search.</p></div>}
      <p className="people-limit">Showing up to 48 matching members. Search by name to narrow the directory.</p>
    </div>
  );
}
