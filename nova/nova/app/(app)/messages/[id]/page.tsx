import { notFound } from 'next/navigation';
import { Live } from '@/components/client';
import { Action, Report } from '@/components/ui';
import { session, when } from '@/lib/supabase';

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The id goes into a filter string below, so require a real UUID.
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, me } = await session();
  const { data: other } = await supabase.from('profiles').select('name').eq('id', id).maybeSingle();
  if (!other) notFound();
  await supabase.from('direct_messages').update({ read_at: new Date().toISOString() })
    .eq('sender_id', id).eq('recipient_id', me.id).is('read_at', null);
  const { data } = await supabase.from('direct_messages').select('*')
    .or(`and(sender_id.eq.${me.id},recipient_id.eq.${id}),and(sender_id.eq.${id},recipient_id.eq.${me.id})`)
    .order('created_at', { ascending: false }).limit(100);
  const here = `/messages/${id}`;
  return (
    <>
      <h1>{other.name}</h1>
      <small>Not end-to-end encrypted. Administrators see a message only if it is reported.</small>
      <Live table="direct_messages" filter={`recipient_id=eq.${me.id}`} />
      <Live table="direct_messages" filter={`sender_id=eq.${me.id}`} />
      {[...(data ?? [])].reverse().map((m: any) => (
        <div key={m.id} className={m.sender_id === me.id ? 'card pinned' : 'card'}>
          <small>{m.sender_id === me.id ? 'You' : other.name} · {when(m.created_at)}{m.sender_id === me.id && m.read_at && ' · read'}</small>
          <p>{m.body}</p>
          {m.sender_id === me.id
            ? <Action op="deleteDirectMessage" back={here} hidden={{ id: m.id }}><button className="ghost">Delete</button></Action>
            : <Report kind="direct_message" id={m.id} back={here} />}
        </div>
      ))}
      <Action op="directMessage" back={here} hidden={{ id }} className="stack">
        <textarea name="body" required maxLength={4000} placeholder="Write a message" />
        <button>Send</button>
      </Action>
    </>
  );
}
