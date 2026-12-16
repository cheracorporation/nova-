import { session } from '@/lib/supabase';

// Super Admin export. Runs as the signed-in user, so direct messages are excluded by design.
const TABLES = ['profiles', 'user_emails', 'settings', 'groups', 'memberships', 'topics', 'thoughts',
  'comments', 'reactions', 'polls', 'poll_options', 'poll_votes', 'announcements', 'group_messages',
  'attachments', 'reports', 'audit_log'];

export async function GET() {
  const { supabase, me } = await session();
  if (!me.is_owner) return new Response('Forbidden', { status: 403 });
  const out: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    out[table] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select('*').range(from, from + 999);
      if (error) return new Response(`Export failed on ${table}: ${error.message}`, { status: 500 });
      out[table].push(...data);
      if (data.length < 1000) break;
    }
  }
  return new Response(JSON.stringify(out), {
    headers: {
      'content-type': 'application/json',
      'content-disposition': 'attachment; filename="nova-export.json"',
      'cache-control': 'no-store',
    },
  });
}
