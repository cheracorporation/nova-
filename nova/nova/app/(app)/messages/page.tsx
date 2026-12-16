import Link from 'next/link';
import { Live } from '@/components/client';
import { session, when } from '@/lib/supabase';

export default async function Messages() {
  const { supabase, me } = await session();
  const [{ data: recent }, { data: mine }] = await Promise.all([
    supabase.from('direct_messages')
      .select('sender_id, recipient_id, body, read_at, created_at')
      .order('created_at', { ascending: false }).limit(500),
    supabase.from('memberships').select('group_id').eq('user_id', me.id).eq('status', 'active'),
  ]);

  const last = new Map<string, any>();
  const unread = new Map<string, number>();
  for (const message of recent ?? []) {
    const other = message.sender_id === me.id ? message.recipient_id : message.sender_id;
    if (!last.has(other)) last.set(other, message);
    if (message.recipient_id === me.id && !message.read_at) {
      unread.set(other, (unread.get(other) ?? 0) + 1);
    }
  }

  const groupIds = (mine ?? []).map((x: any) => x.group_id);
  const { data: peers } = groupIds.length
    ? await supabase.from('memberships').select('user_id')
        .in('group_id', groupIds).eq('status', 'active').neq('user_id', me.id)
    : { data: [] };
  const ids = [...new Set([...last.keys(), ...(peers ?? []).map((p: any) => p.user_id)])];
  const { data: people } = ids.length
    ? await supabase.from('profiles').select('id, name').in('id', ids).order('name')
    : { data: [] };
  const name = new Map((people ?? []).map((p: any) => [p.id, p.name]));
  const conversations = [...last.entries()].sort((a, b) =>
    Date.parse(b[1].created_at) - Date.parse(a[1].created_at));
  const suggestions = (people ?? []).filter((p: any) => !last.has(p.id));

  return (
    <>
      <Live table="direct_messages" />
      <section className="messages-hero">
        <div>
          <p className="eyebrow">YOUR PRIVATE SPACE</p>
          <h1>Conversations<span>.</span></h1>
          <p className="muted">Catch up with people from your communities and keep good discussions going.</p>
        </div>
        <div className="messages-total">
          <strong>{conversations.length}</strong>
          <span>active chats</span>
        </div>
      </section>

      <div className="messages-section-head">
        <div><h2>Recent conversations</h2><p className="muted">Your latest direct messages</p></div>
        <span className="messages-count">{unread.size} unread chats</span>
      </div>

      {conversations.length ? (
        <div className="conversation-list">
          {conversations.map(([other, message]) => {
            const displayName = String(name.get(other) ?? 'NOVA member');
            const pending = unread.get(other) ?? 0;
            return (
              <Link className="conversation-card" href={`/messages/${other}`} key={other}>
                <span className="conversation-avatar">{displayName.trim().charAt(0).toUpperCase()}</span>
                <span className="conversation-copy">
                  <strong>{displayName}</strong>
                  <span className="conversation-preview">{message.sender_id === me.id ? 'You: ' : ''}{message.body}</span>
                </span>
                <span className="conversation-meta">
                  <small>{when(message.created_at)}</small>
                  {pending > 0 && <b className="unread-pill">{pending > 99 ? '99+' : pending}</b>}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="empty-state messages-empty">
          <span>✳</span><h3>Your next conversation starts here</h3>
          <p>Connect with someone from a group you belong to and start exchanging ideas.</p>
        </div>
      )}

      <div className="messages-section-head people-heading">
        <div><h2>People you can message</h2><p className="muted">Members who share a group with you</p></div>
      </div>
      {suggestions.length ? (
        <div className="people-grid">
          {suggestions.map((person: any) => (
            <Link className="person-card" href={`/messages/${person.id}`} key={person.id}>
              <span className="conversation-avatar">{person.name.trim().charAt(0).toUpperCase()}</span>
              <strong>{person.name}</strong>
              <span>Start conversation ↗</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="muted">No new contacts yet. Join more groups to meet people.</p>
      )}
      <p className="messages-privacy">Direct messages are not end-to-end encrypted. Keep sensitive information out of chat.</p>
    </>
  );
}
