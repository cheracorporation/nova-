import Link from 'next/link';
import { Live } from '@/components/client';
import { session } from '@/lib/supabase';

export default async function Messages() {
  const { supabase, me } = await session();
  const [{ data: recent }, { data: mine }] = await Promise.all([
    supabase.from('direct_messages').select('sender_id, recipient_id, body, read_at').order('created_at', { ascending: false }).limit(500),
    supabase.from('memberships').select('group_id').eq('user_id', me.id).eq('status', 'active'),
  ]);
  const last = new Map<string, any>();
  for (const m of recent ?? []) {
    const other = m.sender_id === me.id ? m.recipient_id : m.sender_id;
    if (!last.has(other)) last.set(other, m);
  }
  const { data: peers } = await supabase.from('memberships').select('user_id')
    .in('group_id', (mine ?? []).map((x: any) => x.group_id)).eq('status', 'active').neq('user_id', me.id);
  const ids = [...new Set([...last.keys(), ...(peers ?? []).map((p: any) => p.user_id)])];
  const { data: people } = await supabase.from('profiles').select('id, name').in('id', ids).order('name');
  const name = new Map((people ?? []).map((p: any) => [p.id, p.name]));

  return (
    <>
      <h1>Messages</h1>
      <Live table="direct_messages" />
      {[...last].map(([other, m]) => (
        <div key={other} className="card">
          <Link href={`/messages/${other}`}><b>{String(name.get(other) ?? 'Member')}</b></Link>
          {m.recipient_id === me.id && !m.read_at && ' • new'}
          <div className="muted">{m.body.slice(0, 80)}</div>
        </div>
      ))}
      <h2>Start a conversation</h2>
      <p className="muted">You can message people who share a group with you.</p>
      {people?.filter((p: any) => !last.has(p.id)).map((p: any) =>
        <div key={p.id}><Link href={`/messages/${p.id}`}>{p.name}</Link></div>)}
    </>
  );
}
