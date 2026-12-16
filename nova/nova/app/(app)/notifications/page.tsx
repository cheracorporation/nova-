import Link from 'next/link';
import { Live } from '@/components/client';
import { Action } from '@/components/ui';
import { session, when } from '@/lib/supabase';

const labels: Record<string, string> = {
  direct_message: 'MESSAGE',
  group_message: 'GROUP CHAT',
  comment: 'DISCUSSION',
};

export default async function Notifications() {
  const { supabase, me } = await session();
  const { data: items } = await supabase.from('notifications')
    .select('id, actor_id, kind, title, body, href, read_at, created_at')
    .eq('recipient_id', me.id).order('created_at', { ascending: false }).limit(100);
  const actorIds = [...new Set((items ?? []).map((x: any) => x.actor_id).filter(Boolean))];
  const { data: actors } = actorIds.length
    ? await supabase.from('profiles').select('id, name').in('id', actorIds)
    : { data: [] };
  const names = new Map((actors ?? []).map((x: any) => [x.id, x.name]));
  const unread = (items ?? []).filter((x: any) => !x.read_at).length;

  return (
    <>
      <Live table="notifications" filter={`recipient_id=eq.${me.id}`} />
      <section className="notifications-hero">
        <div><p className="eyebrow">STAY IN THE LOOP</p><h1>Notifications<span>.</span></h1>
          <p className="muted">Replies, conversations and activity from your NOVA communities.</p></div>
        <div className="messages-total"><strong>{unread}</strong><span>unread</span></div>
      </section>
      <div className="notifications-toolbar">
        <div><h2>Recent activity</h2><p className="muted">Your latest 100 notifications</p></div>
        {unread > 0 && <Action op="markAllNotifications" back="/notifications"><button className="ghost">Mark all as read</button></Action>}
      </div>
      {items?.length ? <div className="notification-list">
        {items.map((n: any) => (
          <article key={n.id} className={n.read_at ? 'notification-row' : 'notification-row unread'}>
            <span className="notification-symbol">{n.kind === 'direct_message' ? '✉' : n.kind === 'comment' ? '↳' : '◎'}</span>
            <div className="notification-copy">
              <small>{labels[n.kind] ?? 'NOVA'} · {when(n.created_at)}</small>
              <strong>{n.title}</strong>
              {n.body && <p>{n.body}</p>}
              <div className="notification-actions">
                <Link href={n.href}>Open activity ↗</Link>
                {!n.read_at && <Action op="markNotification" back="/notifications" hidden={{ id: n.id }}><button className="text-button">Mark read</button></Action>}
              </div>
            </div>
            {!n.read_at && <span className="unread-dot" aria-label="Unread" />}
          </article>
        ))}
      </div> : <div className="empty-state messages-empty"><span>✳</span><h3>You’re all caught up</h3><p>When someone messages you or joins the conversation, you’ll see it here.</p></div>}
    </>
  );
}
