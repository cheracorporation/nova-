import Link from 'next/link';
import { session, when } from '@/lib/supabase';

const VIEWS = [['latest', 'Latest'], ['discussed', 'Most discussed'], ['saved', 'Saved topics']];
const count = (rows: any[] | null | undefined) => rows?.[0]?.count ?? 0;
const pageUrl = (view: string, page: number) => `/?view=${view}&page=${page}`;

export default async function Feed({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const params = await searchParams;
  const view = VIEWS.some(([key]) => key === params.view) ? (params.view ?? 'latest') : 'latest';
  const page = Math.max(1, Math.min(5, Number.parseInt(params.page ?? '1', 10) || 1));
  const pageSize = 20;
  const { supabase, me } = await session();

  let query = supabase.from('thoughts')
    .select('id, body, created_at, topic_id, author:profiles!thoughts_author_id_fkey(name), topic:topics(title), group:groups(name), comments(count), reactions(count)')
    .order('created_at', { ascending: false }).limit(100);
  if (view === 'saved') {
    const { data: saved } = await supabase.from('saved_topics').select('topic_id').eq('user_id', me.id);
    const ids = (saved ?? []).map((x: any) => x.topic_id);
    if (!ids.length) query = query.eq('id', '00000000-0000-0000-0000-000000000000');
    else query = query.in('topic_id', ids);
  }
  const [{ data: thoughts }, { data: notices }] = await Promise.all([
    query,
    supabase.from('announcements').select('*').is('group_id', null).order('created_at', { ascending: false }).limit(3),
  ]);
  const list = [...(thoughts ?? [])];
  if (view === 'discussed') list.sort((a, b) => (count(b.comments) * 2 + count(b.reactions)) - (count(a.comments) * 2 + count(a.reactions)));
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = list.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="feed-page">
      <section className="feed-hero"><div><p className="eyebrow">IDEAS MOVE US FORWARD</p><h1>Thoughts worth<br/><span>sharing.</span></h1><p className="muted">A living stream of questions, perspectives and conversations from across NOVA.</p></div><Link href="/groups" className="button-secondary">Find your community ↗</Link></section>
      {notices?.map((n: any) => <div key={n.id} className="card pinned">📣 {n.body}</div>)}
      <div className="feed-toolbar"><div><h2>Your feed</h2><p className="muted">The latest ideas from your communities.</p></div><nav className="feed-tabs" aria-label="Feed views">{VIEWS.map(([key, label]) =>
        <Link key={key} className={view === key ? 'active' : ''} href={pageUrl(key, 1)}>{label}</Link>)}</nav></div>
      {!pageItems.length && <div className="empty-state"><span>✳</span><h3>{view === 'saved' ? 'No saved discussions yet' : 'Your feed is just getting started'}</h3><p>{view === 'saved' ? 'Save a topic from any discussion to keep it close.' : 'Join a community and add your perspective to the conversation.'}</p><Link href={view === 'saved' ? '/groups' : '/groups'}>Explore communities ↗</Link></div>}
      <div className="thought-feed">{pageItems.map((t: any) => (
        <article key={t.id} className="thought-card">
          <div className="thought-card-meta"><span>{t.group?.name ?? 'NOVA community'}</span><span>{when(t.created_at)}</span></div>
          <h3><Link href={`/topics/${t.topic_id}`}>{t.topic?.title ?? 'Discussion'}</Link></h3>
          <p>{t.body.length > 500 ? `${t.body.slice(0, 500)}…` : t.body}</p>
          <div className="thought-card-footer"><span>{t.author?.name ?? 'NOVA member'}</span><span>{count(t.comments)} comments</span><span>{count(t.reactions)} reactions</span><Link href={`/topics/${t.topic_id}`}>Join discussion ↗</Link></div>
        </article>
      ))}</div>
      {list.length > pageSize && <nav className="feed-pagination" aria-label="Feed pages"><span>Page {currentPage} of {totalPages} · newest 100 matching thoughts</span><div>{currentPage > 1 && <Link href={pageUrl(view, currentPage - 1)}>← Newer</Link>}{currentPage < totalPages && <Link href={pageUrl(view, currentPage + 1)}>Older →</Link>}</div></nav>}
    </div>
  );
}
