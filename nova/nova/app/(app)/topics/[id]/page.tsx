import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Action, Report } from '@/components/ui';
import { session, when } from '@/lib/supabase';

const REACTIONS = [['like', '👍 Like'], ['insightful', '💡 Insightful'], ['disagree', '🤔 Disagree']];

export default async function Topic({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await session();
  const { data: topic } = await supabase.from('topics')
    .select('*, group:groups!topics_group_id_fkey(id, name, allow_attachments), creator:profiles!topics_created_by_fkey(name)')
    .eq('id', id).maybeSingle();
  if (!topic) notFound();
  const [{ data: thoughts }, { data: saved }, { data: m }] = await Promise.all([
    supabase.from('thoughts')
      .select('*, author:profiles!thoughts_author_id_fkey(name), comments(*, author:profiles!comments_author_id_fkey(name)), reactions(kind, user_id), attachments(path, name)')
      .eq('topic_id', id).order('pinned', { ascending: false }).order('created_at'),
    supabase.from('saved_topics').select('topic_id').eq('topic_id', id).eq('user_id', me.id).maybeSingle(),
    supabase.from('memberships').select('role').eq('group_id', topic.group_id).eq('user_id', me.id).maybeSingle(),
  ]);
  const admin = me.is_owner || m?.role === 'admin';
  const here = `/topics/${id}`;
  const open = Date.parse(topic.publish_at) <= Date.now() && (!topic.deadline || Date.parse(topic.deadline) > Date.now());

  // Attachments are private: hand out links that expire after an hour.
  const paths = (thoughts ?? []).flatMap((t: any) => t.attachments.map((a: any) => a.path));
  const { data: signed } = paths.length
    ? await supabase.storage.from('attachments').createSignedUrls(paths, 3600)
    : { data: [] };
  const url = new Map((signed ?? []).map((x: any) => [x.path, x.signedUrl]));

  const comments = (t: any, parent: string | null) => t.comments
    .filter((c: any) => c.parent_id === parent)
    .sort((a: any, b: any) => a.created_at.localeCompare(b.created_at))
    .map((c: any) => (
      <div key={c.id} className="thread">
        <small>{c.author.name} · {when(c.created_at)}</small>
        <p>{c.body}</p>
        <div className="row">
          <details className="inline">
            <summary>Reply</summary>
            <Action op="comment" back={here} hidden={{ id: t.id, parent: c.id }} className="row">
              <input name="body" required maxLength={4000} />
              <button>Reply</button>
            </Action>
          </details>
          {(admin || c.author_id === me.id) &&
            <Action op="deleteComment" back={here} hidden={{ id: c.id }}><button className="ghost">Delete</button></Action>}
          {c.author_id !== me.id && <Report kind="comment" id={c.id} back={here} />}
        </div>
        {comments(t, c.id)}
      </div>
    ));

  return (
    <>
      <Link href={`/groups/${topic.group.id}`}>← {topic.group.name}</Link>
      <h1>{topic.title}</h1>
      <p className="muted">
        Assigned {when(topic.publish_at)}{topic.creator && ` by ${topic.creator.name}`}
        {topic.deadline && ` · deadline ${when(topic.deadline)}`}
      </p>
      <p>{topic.description}</p>
      {topic.guidelines && <div className="card"><b>Guidelines</b><p>{topic.guidelines}</p></div>}
      <div className="row">
        <Action op={saved ? 'unsave' : 'save'} back={here} hidden={{ id }}><button className="ghost">{saved ? '★ Saved' : '☆ Save'}</button></Action>
        {admin && <Action op="deleteTopic" back={`/groups/${topic.group.id}`} hidden={{ id }}><button className="ghost">Delete topic</button></Action>}
      </div>

      {open ? (
        <Action op="post" back={here} hidden={{ id }} className="stack card">
          <textarea name="body" required maxLength={10000} placeholder="Your thoughts…" />
          {topic.group.allow_attachments &&
            <input type="file" name="files" multiple accept="image/*,.pdf,.txt,.docx" aria-label="Attachments, 4 MB total" />}
          <button>Publish</button>
        </Action>
      ) : <p className="muted">This topic is not open for new thoughts.</p>}

      {thoughts?.map((t: any) => (
        <article key={t.id} className={t.pinned ? 'card pinned' : 'card'}>
          <small>{t.pinned && '📌 '}{t.author.name} · {when(t.created_at)}{t.updated_at && ' · edited'}</small>
          <p>{t.body}</p>
          {t.attachments.map((a: any) => <div key={a.path}><a href={url.get(a.path) as string} target="_blank" rel="noreferrer">📎 {a.name}</a></div>)}
          <div className="row">
            {REACTIONS.map(([kind, label]) => {
              const mine = t.reactions.some((r: any) => r.kind === kind && r.user_id === me.id);
              return (
                <Action key={kind} op="react" back={here} hidden={{ id: t.id, kind }}>
                  <button className={mine ? '' : 'ghost'}>{label} {t.reactions.filter((r: any) => r.kind === kind).length}</button>
                </Action>
              );
            })}
            {admin && <Action op="pin" back={here} hidden={{ id: t.id, value: String(!t.pinned) }}><button className="ghost">{t.pinned ? 'Unpin' : 'Pin'}</button></Action>}
            {(admin || t.author_id === me.id) && <Action op="deleteThought" back={here} hidden={{ id: t.id }}><button className="ghost">Delete</button></Action>}
            {t.author_id !== me.id && <Report kind="thought" id={t.id} back={here} />}
          </div>
          {t.author_id === me.id && (
            <details>
              <summary>Edit</summary>
              <Action op="editThought" back={here} hidden={{ id: t.id }} className="stack">
                <textarea name="body" defaultValue={t.body} required maxLength={10000} />
                <button>Save changes</button>
              </Action>
            </details>
          )}
          {comments(t, null)}
          <Action op="comment" back={here} hidden={{ id: t.id }} className="row">
            <input name="body" placeholder="Add a comment" required maxLength={4000} />
            <button className="ghost">Comment</button>
          </Action>
        </article>
      ))}
    </>
  );
}
