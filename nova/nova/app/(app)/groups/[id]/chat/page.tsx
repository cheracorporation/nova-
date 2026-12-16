import Link from 'next/link';
import { Live } from '@/components/client';
import { Action, Report } from '@/components/ui';
import { session, when } from '@/lib/supabase';

export default async function Chat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await session();
  const { data } = await supabase.from('group_messages')
    .select('*, sender:profiles!group_messages_sender_id_fkey(name)')
    .eq('group_id', id).order('created_at', { ascending: false }).limit(100);
  const here = `/groups/${id}/chat`;
  return (
    <>
      <h1>Group chat</h1>
      <Link href={`/groups/${id}`}>← Back to group</Link>
      <Live table="group_messages" filter={`group_id=eq.${id}`} />
      {[...(data ?? [])].reverse().map((m: any) => (
        <div key={m.id} className="card">
          <small>{m.sender.name} · {when(m.created_at)}</small>
          <p>{m.body}</p>
          {m.sender_id === me.id
            ? <Action op="deleteGroupMessage" back={here} hidden={{ id: m.id }}><button className="ghost">Delete</button></Action>
            : <Report kind="group_message" id={m.id} back={here} />}
        </div>
      ))}
      <Action op="groupMessage" back={here} hidden={{ group: id }} className="stack">
        <textarea name="body" required maxLength={4000} placeholder="Message the group" />
        <button>Send</button>
      </Action>
    </>
  );
}
