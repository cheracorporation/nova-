import Link from 'next/link';
import { session, when } from '@/lib/supabase';

const VIEWS = [['latest', 'Latest'], ['discussed', 'Most discussed'], ['saved', 'Saved topics']];
const count = (rows: any[] | null | undefined) => rows?.[0]?.count ?? 0;

export default async function Feed({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view ?? 'latest';
  const { supabase, me } = await session();
  let query = supabase.from('thoughts')
    .select('id, body, created_at, topic_id, author:profiles!thoughts_author_id_fkey(name), topic:topics(title), group:groups(name), comments(count), reactions(count)')
    .order('created_at', { ascending: false }).limit(50);
  if (view === 'saved') {
    const { data: saved } = await supabase.from('saved_topics').select('topic_id').eq('user_id', me.id);
    query = query.in('topic_id', (saved ?? []).map((x: any) => x.topic_id));
  }
  const [{ data: thoughts }, { data: notices }] = await Promise.all([
    query,
    supabase.from('announcements').select('*').is('group_id', null).order('created_at', { ascending: false }).limit(3),
  ]);
  const list = [...(thoughts ?? [])];
  // "Most discussed" ranks the 50 newest thoughts by comment count.
  if (view === 'discussed') list.sort((a, b) => (count(b.comments) * 2 + count(b.reactions)) - (count(a.comments) * 2 + count(a.reactions)));

  return (
    <>
      <h1>Thought Feed</h1>
      {notices?.map((n: any) => <div key={n.id} className="card pinned">📣 {n.body}</div>)}
      <div className="row">{VIEWS.map(([key, label]) =>
        <Link key={key} href={`/?view=${key}`}>{view === key ? <b>{label}</b> : label}</Link>)}</div>
      {!list.length && <p className="muted">Nothing here yet. <Link href="/groups">Join a group</Link> to see its discussions.</p>}
      {list.map((t: any) => (
        <article key={t.id} className="card">
          <small>{t.group?.name ?? 'NOVA community'} · {when(t.created_at)}</small>
          <div><Link href={`/topics/${t.topic_id}`}>{t.topic.title}</Link></div>
          <p>{t.body.length > 400 ? `${t.body.slice(0, 400)}…` : t.body}</p>
          <small>{t.author?.name ?? 'NOVA member'} · {count(t.comments)} comments · {count(t.reactions)} reactions</small>
        </article>
      ))}
    </>
  );
}
